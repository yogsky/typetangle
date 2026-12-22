import path from "node:path";
import ts from "typescript";
import { TypeDiffer, type DiffResult, type Issue } from "./diff.ts";
import { displayPath, kindText, matchedPhrase, noteOf, plainDetail } from "./render.ts";

const root = () => path.resolve(import.meta.dirname, "..");

export const COMPILER_OPTIONS: ts.CompilerOptions = {
  strict: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  jsx: ts.JsxEmit.ReactJSX,
  skipLibCheck: true,
  noEmit: true,
  types: [],
};

/** Builds a program from in-memory sources. Files live under the project dir so node_modules resolves. */
export function virtualProgram(files: Record<string, string>): { program: ts.Program; fileNames: string[] } {
  const host = ts.createCompilerHost(COMPILER_OPTIONS);
  const virtual = new Map(Object.entries(files).map(([name, text]) => [path.join(root(), "virtual", name), text]));
  const realGetSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (fileName, languageVersion, ...rest) => {
    const text = virtual.get(path.resolve(fileName));
    return text === undefined ? realGetSourceFile(fileName, languageVersion, ...rest) : ts.createSourceFile(fileName, text, languageVersion, true);
  };
  const realFileExists = host.fileExists.bind(host);
  host.fileExists = (f) => virtual.has(path.resolve(f)) || realFileExists(f);
  const realReadFile = host.readFile.bind(host);
  host.readFile = (f) => virtual.get(path.resolve(f)) ?? realReadFile(f);
  const fileNames = [...virtual.keys()];
  return { program: ts.createProgram(fileNames, COMPILER_OPTIONS, host), fileNames };
}

export interface Explained {
  /** Absolute path of the file the error is in. */
  fileName: string;
  /** Range of the TypeScript diagnostic (character offsets). */
  start: number;
  length: number;
  /** Every TypeScript diagnostic range that this one explanation covers (several errors on a statement share it). */
  ranges: { start: number; length: number }[];
  file: string;
  line: number;
  /** TypeScript's own message, flattened. */
  native: string;
  code: number;
  /** TS2769: the call is overloaded, so the comparison is against whichever overload TypeScript picked to report. */
  overloaded: boolean;
  /** What the problems hang off, when it has a name: `settings: Settings` for a declaration, `<Button>` for a JSX element. */
  rootLabel?: string;
  result: DiffResult;
}

/** The enclosing property (`key: value`) or JSX attribute of a location in this file, so a problem can be found from anywhere on it. */
function scopeOf(sf: ts.SourceFile, loc: { file: string; start: number } | undefined): { start: number; end: number } | undefined {
  if (!loc || loc.file !== sf.fileName) return undefined;
  let deepest: ts.Node | undefined;
  const visit = (n: ts.Node) => {
    if (n.getStart(sf) <= loc.start && loc.start < n.getEnd()) {
      deepest = n;
      ts.forEachChild(n, visit);
    }
  };
  visit(sf);
  let n = deepest;
  while (n && !(ts.isPropertyAssignment(n) || ts.isShorthandPropertyAssignment(n) || ts.isJsxAttribute(n))) n = n.parent;
  return n ? { start: n.getStart(sf), end: n.getEnd() } : undefined;
}

function rootLabelOf(anchor: ts.Node): string | undefined {
  if (ts.isJsxOpeningElement(anchor) || ts.isJsxSelfClosingElement(anchor)) return `<${anchor.tagName.getText()}>`;
  const p = anchor.parent;
  if (p && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return p.type ? `${p.name.text}: ${p.type.getText()}` : p.name.text;
  return undefined;
}

function deepestNodeAt(sf: ts.SourceFile, start: number, length: number): ts.Node | undefined {
  let found: ts.Node | undefined;
  const visit = (n: ts.Node) => {
    if (n.getStart(sf) === start && n.getEnd() === start + length) found = n; // keep the deepest match
    if (n.getStart(sf) <= start && n.getEnd() >= start + length) ts.forEachChild(n, visit);
  };
  visit(sf);
  return found;
}

interface Pair {
  /** The node that identifies this comparison; errors that resolve to the same anchor are reported once. */
  anchor: ts.Node;
  source: ts.Type;
  target: ts.Type;
  root: string;
  /** Overrides the default single-pair diff (used for JSX, where each attribute is its own pair). */
  run?: () => DiffResult;
}

const isLiteralish = (n: ts.Node) =>
  ts.isObjectLiteralExpression(n) ||
  ts.isArrayLiteralExpression(n) ||
  ts.isPropertyAssignment(n) ||
  ts.isShorthandPropertyAssignment(n) ||
  ts.isParenthesizedExpression(n) ||
  ts.isSpreadAssignment(n) ||
  ts.isSpreadElement(n);

/** Climbs out of nested object/array literals so the whole literal is compared, not one leaf of it. */
function climbLiteral(node: ts.Node): ts.Node {
  let n = node;
  while (n.parent && isLiteralish(n.parent)) n = n.parent;
  return n;
}

function jsxElementOf(node: ts.Node): ts.JsxOpeningLikeElement | undefined {
  for (let n: ts.Node = node; ; ) {
    if (ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) return n;
    const p = n.parent;
    if (!p) return undefined;
    if (isLiteralish(p) || ts.isJsxExpression(p) || ts.isJsxAttribute(p) || ts.isJsxAttributes(p) || ts.isJsxOpeningElement(p) || ts.isJsxSelfClosingElement(p)) n = p;
    else return undefined;
  }
}

/** Whether spreading `expr` could set the prop `name`. Unknown shapes (any, generics, index signatures) count as "could". */
function mayProvide(checker: ts.TypeChecker, expr: ts.Expression, name: string): boolean {
  const check = (t: ts.Type): boolean => {
    if (t.flags & (ts.TypeFlags.Any | ts.TypeFlags.Instantiable)) return true;
    if (t.isUnion() || t.isIntersection()) return t.types.some(check);
    return !!checker.getPropertyOfType(t, name) || !!checker.getIndexTypeOfType(t, ts.IndexKind.String);
  };
  return check(checker.getTypeAtLocation(expr));
}

/** Works out which two types the error is really about. Returns undefined when the shape isn't supported. */
function resolvePair(program: ts.Program, node: ts.Node): Pair | undefined {
  const checker = program.getTypeChecker();
  // JSX: compare the element's whole attribute bag with the component's props, once per element.
  const jsx = jsxElementOf(node);
  if (jsx) {
    const param = checker.getResolvedSignature(jsx)?.getParameters()[0];
    if (!param) return undefined;
    const propsType = checker.getTypeOfSymbolAtLocation(param, jsx);
    const attrs = jsx.attributes.properties;
    const seen = new Set<string>();
    const parts: { source: ts.Type; target: ts.Type; path: string; sourceSym?: ts.Symbol; targetSym?: ts.Symbol; node?: ts.Expression }[] = [];
    for (const [index, a] of attrs.entries()) {
      if (!ts.isJsxAttribute(a)) continue;
      const name = ts.isIdentifier(a.name) ? a.name.text : a.name.getText();
      seen.add(name);
      // A later spread may replace this value, so blaming the attribute could be wrong. Stay quiet about it.
      if (attrs.slice(index + 1).some((later) => ts.isJsxSpreadAttribute(later) && mayProvide(checker, later.expression, name))) continue;
      const prop = checker.getPropertyOfType(propsType, name);
      if (!prop) continue;
      // The checker gives string-literal and bare (`<X disabled />`) attributes no type of their own, but types the name node.
      const expr = a.initializer && ts.isJsxExpression(a.initializer) ? a.initializer.expression : undefined;
      if (a.initializer && ts.isJsxExpression(a.initializer) && !expr) continue;
      const source = expr ? checker.getTypeAtLocation(expr) : checker.getTypeAtLocation(a.name);
      // A stand-in symbol is enough: the differ only reads the declaration to locate the attribute.
      parts.push({ source, target: checker.getTypeOfSymbolAtLocation(prop, jsx), path: name, sourceSym: { declarations: [a] } as unknown as ts.Symbol, targetSym: prop, node: expr });
    }
    const hasSpread = attrs.some((a) => ts.isJsxSpreadAttribute(a));
    const hasChildren = ts.isJsxOpeningElement(jsx) && jsx.parent.children.some((c) => !ts.isJsxText(c) || c.getText().trim() !== "");
    const run = () =>
      TypeDiffer.runMany(program, parts, (differ) =>
        hasSpread
          ? []
          : checker
              .getPropertiesOfType(propsType)
              .filter((p) => !(p.flags & ts.SymbolFlags.Optional) && !seen.has(p.name) && !(p.name === "children" && hasChildren))
              .map((p): Issue => ({ path: p.name, kind: "missing", expected: differ.short(checker.getTypeOfSymbolAtLocation(p, jsx)) })),
      );
    return { anchor: jsx, source: propsType, target: propsType, root: "", run };
  }

  const parent = node.parent;
  if (ts.isVariableDeclaration(parent) && parent.name === node && parent.initializer) {
    const init = climbLiteral(parent.initializer) as ts.Expression;
    const target = parent.type ? checker.getTypeFromTypeNode(parent.type) : checker.getContextualType(init);
    return target ? { anchor: init, source: checker.getTypeAtLocation(init), target, root: "" } : undefined;
  }
  // Anything inside an object/array literal: compare the whole outermost literal with its contextual type.
  const outer = climbLiteral(ts.isPropertyAssignment(parent) && parent.name === node ? parent : node);
  const expr = ts.isExpression(outer) ? outer : undefined;
  if (expr) {
    const target = checker.getContextualType(expr);
    if (target) return { anchor: expr, source: checker.getTypeAtLocation(expr), target, root: "" };
  }
  return undefined;
}

export function explainAll(program: ts.Program, only?: ts.SourceFile): Explained[] {
  const checker = program.getTypeChecker();
  const out: Explained[] = [];
  const done = new Map<ts.Node, Explained>();
  const seen = new Map<string, Explained>(); // several diagnostics on one statement often yield the same report
  for (const sf of only ? [only] : program.getSourceFiles()) {
    if (sf.isDeclarationFile) continue;
    for (const d of program.getSemanticDiagnostics(sf)) {
      if (d.start === undefined || d.length === undefined) continue;
      const node = deepestNodeAt(sf, d.start, d.length);
      if (!node) continue;
      const p = resolvePair(program, node);
      if (!p) continue;
      const prior = done.get(p.anchor);
      if (prior) {
        prior.ranges.push({ start: d.start, length: d.length });
        continue;
      }
      if (!p.run && checker.isTypeAssignableTo(p.source, p.target)) continue;
      // An overloaded call can have several candidate parameter types; only explain when TypeScript's own message names ours.
      if (d.code === 2769 && !p.run) {
        const native = ts.flattenDiagnosticMessageText(d.messageText, "\n");
        const targetText = checker.typeToString(p.target, undefined, ts.TypeFormatFlags.NoTruncation);
        if (!native.includes(targetText.slice(0, 60))) continue;
      }
      const result = p.run ? p.run() : TypeDiffer.run(program, p.source, p.target, p.root, p.anchor);
      for (const i of result.issues) i.scope = scopeOf(sf, i.source) ?? scopeOf(sf, i.parent?.source);
      // Nothing to add over TypeScript's own message (the cause is outside what TypeTangle compares): stay silent rather than show an empty report.
      if (result.issues.length === 0) continue;
      const line = sf.getLineAndCharacterOfPosition(d.start).line + 1;
      const key = `${sf.fileName}:${line}:${result.issues.map((i) => `${i.path}|${i.kind}|${i.expected}|${i.actual}`).join(";")}`;
      const twin = seen.get(key);
      if (twin) {
        twin.ranges.push({ start: d.start, length: d.length });
        done.set(p.anchor, twin);
        continue;
      }
      const entry: Explained = {
        fileName: sf.fileName,
        start: d.start,
        length: d.length,
        ranges: [{ start: d.start, length: d.length }],
        file: path.basename(sf.fileName),
        line,
        native: ts.flattenDiagnosticMessageText(d.messageText, "\n"),
        code: d.code,
        overloaded: d.code === 2769,
        rootLabel: rootLabelOf(p.anchor),
        result,
      };
      seen.set(key, entry);
      done.set(p.anchor, entry);
      out.push(entry);
    }
  }
  return out;
}

const KIND_LABEL = { missing: "Missing", "wrong-type": "Type mismatch", "maybe-undefined": "Possibly undefined", "unknown-prop": "Unknown property", rename: "Possible rename" } as const;

export function formatReport(e: Explained): string {
  const { issues, matched, truncated } = e.result;
  const rows = issues.map((i) => ({
    label: i.kind === "maybe-undefined" ? kindText(i) : KIND_LABEL[i.kind],
    path: displayPath(i),
    detail: plainDetail(i),
    note: noteOf(i),
  }));
  const w1 = Math.max(0, ...rows.map((r) => r.label.length));
  const w2 = Math.max(0, ...rows.map((r) => r.path.length));
  const lines = [
    `✖ ${issues.length}${truncated ? "+" : ""} difference${issues.length === 1 ? "" : "s"}${matchedPhrase(matched) ? ` · ${matchedPhrase(matched)}` : ""}`,
    ...rows.map((r) => `  ${r.label.padEnd(w1)}  ${r.path.padEnd(w2)}  ${r.detail}${r.note ? `   (${r.note})` : ""}`),
  ];
  if (e.result.incomplete) lines.push("  note: analysis incomplete - structure deeper/larger than TypeTangle walks, some problems may be missing");
  if (e.overloaded) lines.push("  note: overloaded call, compared against one overload (TypeScript lists each overload separately)");
  return lines.join("\n");
}
