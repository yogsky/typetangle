import path from "node:path";
import ts from "typescript";
import { TypeDiffer, closestName, contextKey, join, locOf, type DiffResult, type Issue, type Loc } from "./diff.ts";
import { toldBy, type Told } from "./native.ts";
import { describeObject, missingProperty, propertyAccessAt, type ObjectInfo, type PropertyAccess } from "./property.ts";
import { contextText, headline, kindText, plainTitle, matchedPhrase, ordered, pathLabel, plainDetail, type Row, reportExtras, sitesPhrase, wrapList, type Seg } from "./render.ts";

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

/** What a value with no property path of its own is called, and where it was handed over. */
export interface Subject {
  kind: "argument" | "return" | "variable";
  /** Its name in a row: the parameter, variable or function. */
  name: string;
  /** How a heading says it; a `code` part is set as code. */
  title: (string | { code: string; at?: Loc })[];
  /** The code that hands the value over, when the name alone does not place it. */
  code?: string;
}

/** One TypeScript diagnostic: where it is, what it says, and which part of the compared value it is about. */
export interface DiagnosticRange {
  start: number;
  length: number;
  told: Told;
  /** Its message, flattened. */
  native: string;
  /** The property its squiggle is on, as a path within the compared value (`server.tls`). Absent when it is about the whole value. */
  path?: string;
}

export interface Explained {
  subject?: Subject;
  /** Absolute path of the file the error is in. */
  fileName: string;
  /** Range of the TypeScript diagnostic (character offsets). */
  start: number;
  length: number;
  /** Every TypeScript diagnostic range that this one explanation covers (several errors on a statement share it). */
  ranges: DiagnosticRange[];
  file: string;
  line: number;
  /** TypeScript's own message, flattened. */
  native: string;
  code: number;
  /** TS2769: the call is overloaded, so the comparison is against whichever overload TypeScript picked to report. */
  overloaded: boolean;
  /** What the problems hang off, when it has a name: `settings: Settings` for a declaration, `<Button>` for a JSX element. */
  rootLabel?: string;
  /** The same label in pieces, with the types it names resolved to their declarations. */
  rootSegs?: Seg[];
  result: DiffResult;
  /** Lines that share this one explanation (the same mismatch, or the same type lacking properties). Only set when there are several. */
  sites?: { start: number; line: number }[];
  /** Set for missing-property errors: the type the properties were asked of. */
  object?: ObjectInfo;
}

function rootLabelOf(anchor: ts.Node): string | undefined {
  if (ts.isJsxOpeningElement(anchor) || ts.isJsxSelfClosingElement(anchor)) return `<${anchor.tagName.getText()}>`;
  const p = anchor.parent;
  if (p && ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return p.type ? `${p.name.text}: ${p.type.getText()}` : p.name.text;
  if (p && ts.isReturnStatement(p)) return "return value";
  return undefined;
}

/** A written type in pieces: every name in it that the checker resolves to a type, and the text between. */
function typeSegs(program: ts.Program, type: ts.TypeNode): Seg[] {
  const checker = program.getTypeChecker();
  const sf = type.getSourceFile();
  const out: Seg[] = [];
  let last = type.getStart(sf);
  const until = (end: number) => {
    if (end > last) out.push({ code: sf.text.slice(last, end) });
  };
  const visit = (n: ts.Node): void => {
    const p = n.parent;
    const names = ts.isIdentifier(n) && ((ts.isTypeReferenceNode(p) && p.typeName === n) || (ts.isQualifiedName(p) && p.right === n && ts.isTypeReferenceNode(p.parent)));
    if (!names) return ts.forEachChild(n, visit);
    let symbol = checker.getSymbolAtLocation(n);
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    const decl = symbol && symbol.flags & ts.SymbolFlags.Type ? symbol.declarations?.[0] : undefined;
    if (!decl) return; // not resolved: it stays plain text
    until(n.getStart(sf));
    // TypeScript's own library types are types too, but nobody wants to be taken to lib.d.ts.
    const at = program.isSourceFileDefaultLibrary(decl.getSourceFile()) ? undefined : locOf(symbol);
    out.push({ code: n.getText(sf), tone: "type", ...(at ? { at } : {}) });
    last = n.getEnd();
  };
  visit(type);
  until(type.getEnd());
  return out;
}

/** Where a name used in code is declared, when that is in the project. */
function declarationOf(program: ts.Program, name: ts.Node): Loc | undefined {
  const checker = program.getTypeChecker();
  let symbol = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(name) ? name.name : name);
  if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
  const decl = symbol?.declarations?.[0];
  return decl && !program.isSourceFileDefaultLibrary(decl.getSourceFile()) ? locOf(symbol) : undefined;
}
const nodeLoc = (n: ts.Node): Loc => ({ file: n.getSourceFile().fileName, start: n.getStart(), end: n.getEnd() });
const linkedTo = (at: Loc | undefined) => (at ? { at } : {});

function rootSegsOf(program: ts.Program, anchor: ts.Node): Seg[] | undefined {
  if (ts.isJsxOpeningElement(anchor) || ts.isJsxSelfClosingElement(anchor)) return [{ code: `<${anchor.tagName.getText()}>`, ...linkedTo(declarationOf(program, anchor.tagName)) }];
  const p = anchor.parent;
  if (!p || !ts.isVariableDeclaration(p) || !ts.isIdentifier(p.name) || !p.type) return undefined;
  return [{ code: p.name.text, at: nodeLoc(p.name) }, { code: ": " }, ...typeSegs(program, p.type)];
}

/** Where a node is inside the compared value: `server.tls`, `roles[0]`. Undefined when it is not inside it, or is all of it. */
function pathWithin(node: ts.Node, anchor: ts.Node): string | undefined {
  const parts: (string | number)[] = [];
  let n = node;
  for (; n !== anchor; n = n.parent) {
    if (!n.parent) return undefined;
    if (ts.isPropertyAssignment(n) || ts.isShorthandPropertyAssignment(n)) parts.unshift(ts.isComputedPropertyName(n.name) ? n.name.expression.getText() : ts.isPrivateIdentifier(n.name) ? n.name.getText() : n.name.text);
    else if (ts.isJsxAttribute(n)) parts.unshift(n.name.getText());
    else if (ts.isArrayLiteralExpression(n.parent)) parts.unshift(n.parent.elements.indexOf(n as ts.Expression));
  }
  return parts.reduce<string>((path, x) => (typeof x === "number" ? `${path}[${x}]` : join(path, x)), "") || undefined;
}

function rangeOf(d: ts.Diagnostic, at?: { node: ts.Node; anchor: ts.Node }): DiagnosticRange {
  const path = at && pathWithin(at.node, at.anchor);
  return { start: d.start!, length: d.length!, told: toldBy(d.messageText, d.code), native: ts.flattenDiagnosticMessageText(d.messageText, "\n"), ...(path ? { path } : {}) };
}

const oneLine = (text: string, max: number) => {
  const flat = text.replace(/\s+/g, " ");
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
};

/** Names the compared value from the syntax and the resolved signature. A name is never made up: without one it is "argument 2". */
function subjectOf(program: ts.Program, anchor: ts.Node): Subject | undefined {
  const checker = program.getTypeChecker();
  // An element's wrong props are about that element (`<UserCard>`), not about whatever returns or receives it.
  if (ts.isJsxOpeningLikeElement(anchor) || ts.isJsxElement(anchor) || ts.isJsxAttributes(anchor)) return undefined;
  let node = anchor;
  // `(x)`, `a ? x : y` and `a ?? x` hand their value on: what matters is where it ends up.
  const passesOn = (up: ts.Node) =>
    ts.isParenthesizedExpression(up) ||
    (ts.isConditionalExpression(up) && up.condition !== node) ||
    (ts.isBinaryExpression(up) && [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(up.operatorToken.kind));
  while (node.parent && passesOn(node.parent)) node = node.parent;
  const p = node.parent;
  if (!p) return undefined;
  if ((ts.isCallExpression(p) || ts.isNewExpression(p)) && p.arguments?.includes(node as ts.Expression)) {
    const index = p.arguments.indexOf(node as ts.Expression);
    const params = checker.getResolvedSignature(p)?.getParameters() ?? [];
    const last = params[params.length - 1]?.valueDeclaration;
    const rest = !!last && ts.isParameter(last) && !!last.dotDotDotToken && index >= params.length - 1;
    const decl = rest ? last : params[index]?.valueDeclaration;
    // `dispatch(...args: [action])` takes one argument, which has no name of its own.
    const fixed = rest && checker.isTupleType(checker.getTypeOfSymbol(params[params.length - 1]!));
    const param = !fixed && decl && ts.isParameter(decl) && ts.isIdentifier(decl.name) && decl.name.text !== "this" ? decl.name.text : undefined;
    const name = param === undefined ? `argument ${index + 1}` : rest ? `${param}[${index - (params.length - 1)}]` : param;
    const fn = oneLine(p.expression.getText(), 40);
    return { kind: "argument", name, title: [...(param === undefined ? [`argument ${index + 1}`] : ["argument ", { code: name, ...linkedTo(decl && !program.isSourceFileDefaultLibrary(decl.getSourceFile()) ? nodeLoc((decl as ts.ParameterDeclaration).name) : undefined) }]), " of ", { code: fn, ...linkedTo(declarationOf(program, p.expression)) }], code: oneLine(p.getText(), 90) };
  }
  const fn = ts.isReturnStatement(p) ? (ts.findAncestor(p, ts.isFunctionLike) as ts.FunctionLikeDeclaration | undefined) : ts.isArrowFunction(p) && p.body === node ? p : undefined;
  if (fn) {
    const owner = fn.parent && (ts.isVariableDeclaration(fn.parent) || ts.isPropertyAssignment(fn.parent)) ? fn.parent.name : undefined;
    const own = fn.name ?? owner;
    return { kind: "return", name: "return value", title: own ? [{ code: own.getText(), at: nodeLoc(own) }, " return value"] : ["return value"] };
  }
  if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return { kind: "variable", name: p.name.text, title: [{ code: p.name.text, at: nodeLoc(p.name) }] };
  return undefined;
}

function deepestNodeAt(sf: ts.SourceFile, start: number, length: number): ts.Node | undefined {
  let found: ts.Node | undefined;
  const visit = (n: ts.Node) => {
    if (n.getStart(sf) === start && n.getEnd() === start + length) found = n; // keep the deepest match
    // A wrong `return value` is reported on the `return` keyword alone, which is not a node of its own.
    else if (ts.isReturnStatement(n) && n.getStart(sf) === start && length === "return".length) found = n;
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

/** What a spread brings, when that can be listed. Undefined for any, generics, unions and index signatures. */
function spreadProps(checker: ts.TypeChecker, a: ts.JsxSpreadAttribute): ts.Symbol[] | undefined {
  const type = checker.getTypeAtLocation(a.expression);
  const plain = (t: ts.Type): boolean => (t.isIntersection() ? t.types.every(plain) : !!(t.flags & ts.TypeFlags.Object));
  return plain(type) && !checker.getIndexInfosOfType(type).length ? checker.getPropertiesOfType(type) : undefined;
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
    // What each prop may end up as, from left to right. The last one wins; an optional property of a spread only might.
    type Given = { source: ts.Type; sym: ts.Symbol; attr?: ts.JsxAttribute; node?: ts.Expression };
    const given = new Map<string, Given[]>();
    let listed = true;
    for (const a of attrs) {
      if (ts.isJsxSpreadAttribute(a)) {
        const props = spreadProps(checker, a);
        if (!props) {
          // It may replace what came before, so blaming that could be wrong. Stay quiet about it.
          listed = false;
          for (const name of given.keys()) if (mayProvide(checker, a.expression, name)) given.set(name, []);
          continue;
        }
        for (const p of props) {
          const whole = checker.getTypeOfSymbolAtLocation(p, a);
          const target = checker.getPropertyOfType(propsType, p.name);
          const optional = !!(p.flags & ts.SymbolFlags.Optional);
          const before = optional ? given.get(p.name) : undefined;
          // Left out, it leaves what was there, or a prop that may be missing: its own undefined is no mismatch then.
          const fine = optional && (seen.has(p.name) || !target || !!(target.flags & ts.SymbolFlags.Optional));
          const sources = !fine || !whole.isUnion() ? [whole] : whole.types.some((t) => t.flags & ts.TypeFlags.Null) ? whole.types.filter((t) => !(t.flags & ts.TypeFlags.Undefined)) : [checker.getNonNullableType(whole)];
          given.set(p.name, [...(before ?? []), ...sources.map((source) => ({ source, sym: p }))]);
          if (!optional) seen.add(p.name);
        }
        continue;
      }
      const name = ts.isIdentifier(a.name) ? a.name.text : a.name.getText();
      seen.add(name);
      // The checker gives string-literal and bare (`<X disabled />`) attributes no type of their own, but types the name node.
      const expr = a.initializer && ts.isJsxExpression(a.initializer) ? a.initializer.expression : undefined;
      const empty = a.initializer && ts.isJsxExpression(a.initializer) && !expr;
      // A stand-in symbol is enough: the differ only reads the declaration to locate the attribute.
      const sym = { declarations: [a] } as unknown as ts.Symbol;
      given.set(name, empty ? [] : [{ source: checker.getTypeAtLocation(expr ?? a.name), sym, attr: a, node: expr }]);
    }
    const hasChildren = ts.isJsxOpeningElement(jsx) && jsx.parent.children.some((c) => !ts.isJsxText(c) || c.getText().trim() !== "");
    // Children written between the tags replace any that a spread brings.
    if (hasChildren && !given.get("children")?.[0]?.attr) given.delete("children");
    const unknown: ts.JsxAttribute[] = [];
    const parts: { source: ts.Type; target: ts.Type; path: string; sourceSym?: ts.Symbol; targetSym?: ts.Symbol; node?: ts.Expression }[] = [];
    for (const [name, all] of given) {
      const prop = checker.getPropertyOfType(propsType, name);
      if (!prop) {
        // TypeScript accepts any name that arrives through a spread.
        const attr = listed && all.length === 1 ? all[0]!.attr : undefined;
        if (attr && isUnknownProp(checker, jsx, propsType, name)) unknown.push(attr);
        continue;
      }
      const target = checker.getTypeOfSymbolAtLocation(prop, jsx);
      // One row per prop: of several possible values, the last that does not fit.
      const one = all.filter((g) => !checker.isTypeAssignableTo(g.source, target)).pop() ?? all.at(-1);
      if (one) parts.push({ source: one.source, target, path: name, sourceSym: one.sym, targetSym: prop, node: one.node });
    }
    const run = () =>
      TypeDiffer.runMany(program, parts, (differ) =>
        !listed
          ? []
          : [
              ...unknown.map((a) => unknownProp(checker, propsType, a, seen, differ)),
              ...checker
                .getPropertiesOfType(propsType)
                .filter((p) => !(p.flags & ts.SymbolFlags.Optional) && !given.has(p.name) && !(p.name === "children" && hasChildren))
                .map((p): Issue => {
                  const type = checker.getTypeOfSymbolAtLocation(p, jsx);
                  const target = locOf(p);
                  return { path: p.name, kind: "missing", expected: differ.short(type), types: { expected: [type] }, ...(target ? { target } : {}) };
                }),
            ],
      );
    return { anchor: jsx, source: propsType, target: propsType, root: "", run };
  }

  if (ts.isReturnStatement(node)) return returnPair(checker, node);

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

/**
 * An attribute the component does not take. TypeScript says so only once every other attribute fits, so it is easily
 * missed. Like TypeScript: a name with a dash always passes, one variant that has it is enough, and what JSX itself allows
 * everywhere (`key`, or `css` where a library adds it) is part of the contextual type.
 */
function isUnknownProp(checker: ts.TypeChecker, jsx: ts.JsxOpeningLikeElement, props: ts.Type, name: string): boolean {
  const whole = checker.getContextualType(jsx.attributes);
  if (name.includes("-") || !whole || checker.getPropertyOfType(whole, name)) return false;
  const members = props.isUnion() ? props.types : [props];
  return members.every((m) => !!(m.flags & (ts.TypeFlags.Object | ts.TypeFlags.Intersection)) && !m.getStringIndexType() && !m.getProperty(name));
}

function unknownProp(checker: ts.TypeChecker, props: ts.Type, a: ts.JsxAttribute, given: Set<string>, differ: TypeDiffer): Issue {
  const name = a.name.getText();
  const known = props.getProperties().map((p) => p.name).filter((p) => !given.has(p));
  const hint = closestName(name, known);
  const expr = a.initializer && ts.isJsxExpression(a.initializer) ? a.initializer.expression : undefined;
  const value = checker.getTypeAtLocation(expr ?? a.name);
  const source = locOf({ declarations: [a] } as unknown as ts.Symbol);
  return {
    path: name, kind: "unknown-prop", expected: differ.short(props), types: { expected: [props] },
    ...(hint ? { hint: { name: hint, fits: checker.isTypeAssignableTo(value, checker.getTypeOfSymbol(props.getProperty(hint)!)) } } : {}),
    ...(source ? { source } : {}),
  };
}

/** `return value` against the function's declared (or contextual) return type. */
function returnPair(checker: ts.TypeChecker, node: ts.ReturnStatement): Pair | undefined {
  const value = node.expression;
  const fn = ts.findAncestor(node, ts.isFunctionLike) as ts.FunctionLikeDeclaration | undefined;
  if (!value || !fn || fn.asteriskToken) return undefined;
  let target = fn.type ? checker.getTypeFromTypeNode(fn.type) : checker.getContextualType(value);
  let source: ts.Type | undefined = checker.getTypeAtLocation(value);
  if (ts.getCombinedModifierFlags(fn) & ts.ModifierFlags.Async) {
    target = target && checker.getAwaitedType(target);
    source = checker.getAwaitedType(source);
  }
  return target && source ? { anchor: value, source, target, root: "" } : undefined;
}

/**
 * Adds a missing-property error to the card for its type, so one change to a type that breaks twenty uses reads as one
 * card with a few properties, each listing its lines, rather than twenty separate messages.
 */
function addMissingProperty(program: ts.Program, sf: ts.SourceFile, d: ts.Diagnostic, access: PropertyAccess, cards: Map<ts.Type, Explained>, out: Explained[]) {
  const start = d.start!;
  const length = d.length!;
  const line = sf.getLineAndCharacterOfPosition(start).line + 1;
  const native = ts.flattenDiagnosticMessageText(d.messageText, "\n");
  let card = cards.get(access.objectType);
  let issue = card?.result.issues.find((i) => i.path === access.name);
  if (!issue) {
    const info = card?.object ?? describeObject(program, access.objectType);
    issue = missingProperty(program, access, native, info);
    if (!issue) return;
    issue.source = { file: sf.fileName, start, end: start + length };
    issue.uses = [];
    if (!card) {
      card = {
        fileName: sf.fileName,
        start,
        length,
        ranges: [],
        file: path.basename(sf.fileName),
        line,
        native,
        code: d.code,
        overloaded: false,
        ...(access.subject ? { rootLabel: access.subject } : {}),
        result: { issues: [], matched: 0, truncated: false, incomplete: false },
        object: info,
      };
      cards.set(access.objectType, card);
      out.push(card);
    }
    card.result.issues.push(issue);
  }
  if (card!.rootLabel !== access.subject) delete card!.rootLabel; // asked of several expressions: name none of them
  issue.uses!.push({ start, length, line });
  card!.ranges.push(rangeOf(d));
  addSite(card!, start, line);
}

/** Remembers each further line an explanation covers; a single line needs no list. */
function addSite(e: Explained, start: number, line: number) {
  const sites = e.sites ?? [{ start: e.start, line: e.line }];
  if (sites.some((s) => s.line === line)) return;
  e.sites = [...sites, { start, line }].sort((a, b) => a.line - b.line);
}

/** Two errors are the same finding only if the same two types differ in the same way, pointing at the same declarations. */
function sameFindingKey(file: string, p: Pair, issues: Issue[], subject: Subject | undefined): string {
  const call = subject?.kind === "argument" ? JSON.stringify(subject.title) : "";
  const id = (t: ts.Type) => (t as { id?: number }).id;
  const at = (l?: { file: string; start: number }) => (l ? `${l.file}@${l.start}` : "");
  // Arguments of different functions or parameters are different findings, even with the same two types.
  return [file, call, id(p.source), id(p.target), ...issues.map((i) => [i.path, i.kind, i.expected, i.actual, contextKey(i), at(i.source), at(i.target), i.union?.members.map((m) => m.label).join(), i.within?.members.map((m) => m.label).join()].join("|"))].join(";");
}

export function explainAll(program: ts.Program, only?: ts.SourceFile): Explained[] {
  const checker = program.getTypeChecker();
  const out: Explained[] = [];
  const done = new Map<ts.Node, Explained>();
  const seen = new Map<string, Explained>(); // several diagnostics on one statement often yield the same report
  const repeated = new Map<string, Explained>(); // the same mismatch written on several lines
  const cards = new Map<string, Map<ts.Type, Explained>>(); // missing properties, per file and type
  for (const sf of only ? [only] : program.getSourceFiles()) {
    if (sf.isDeclarationFile) continue;
    for (const d of program.getSemanticDiagnostics(sf)) {
      if (d.start === undefined || d.length === undefined) continue;
      if (d.code === 2488) continue; // "not iterable" is about a method the value lacks, not about two types to compare
      const node = deepestNodeAt(sf, d.start, d.length);
      if (!node) continue;
      if (d.code === 2339 || d.code === 2551) {
        const access = propertyAccessAt(checker, node);
        if (access) {
          let perType = cards.get(sf.fileName);
          if (!perType) cards.set(sf.fileName, (perType = new Map()));
          addMissingProperty(program, sf, d, access, perType, out);
          continue;
        }
      }
      const p = resolvePair(program, node);
      if (!p) continue;
      const prior = done.get(p.anchor);
      if (prior) {
        prior.ranges.push(rangeOf(d, { node, anchor: p.anchor }));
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
      // Nothing to add over TypeScript's own message (the cause is outside what TypeTangle compares): stay silent rather than show an empty report.
      if (result.issues.length === 0) continue;
      const line = sf.getLineAndCharacterOfPosition(d.start).line + 1;
      const key = `${sf.fileName}:${line}:${result.issues.map((i) => `${i.path}|${i.kind}|${i.expected}|${i.actual}`).join(";")}`;
      const twin = seen.get(key);
      if (twin) {
        twin.ranges.push(rangeOf(d, { node, anchor: p.anchor }));
        done.set(p.anchor, twin);
        continue;
      }
      const subject = subjectOf(program, p.anchor);
      // Rows whose path starts at the value itself are named after it.
      if (subject) for (const i of result.issues) if (/^(?:$|\(|\[)/.test(i.path)) i.subject = subject.name;
      const again = sameFindingKey(sf.fileName, p, result.issues, subject);
      const same = repeated.get(again);
      if (same) {
        same.ranges.push(rangeOf(d, { node, anchor: p.anchor }));
        addSite(same, d.start, line);
        if (same.rootLabel !== rootLabelOf(p.anchor)) delete same.rootLabel;
        // Several different values: a heading that names one of them would be wrong about the rest.
        // The same parameter fed by different code keeps its name; only the code of one line is dropped.
        if (same.subject && plainTitle(same.subject.title) !== plainTitle(subject?.title ?? [])) {
          if (same.subject.name !== subject?.name) for (const i of same.result.issues) delete i.subject;
          delete same.subject;
        } else if (same.subject && same.subject.code !== subject?.code) delete same.subject.code;
        done.set(p.anchor, same);
        continue;
      }
      const rootLabel = rootLabelOf(p.anchor);
      const rootSegs = rootSegsOf(program, p.anchor);
      const entry: Explained = {
        fileName: sf.fileName,
        start: d.start,
        length: d.length,
        ranges: [rangeOf(d, { node, anchor: p.anchor })],
        file: path.basename(sf.fileName),
        line,
        native: ts.flattenDiagnosticMessageText(d.messageText, "\n"),
        code: d.code,
        overloaded: d.code === 2769,
        ...(rootLabel ? { rootLabel } : {}),
        ...(rootSegs ? { rootSegs } : {}),
        ...(subject ? { subject } : {}),
        result,
      };
      seen.set(key, entry);
      repeated.set(again, entry);
      done.set(p.anchor, entry);
      out.push(entry);
    }
  }
  return out;
}

export function formatReport(e: Explained): string {
  const { issues, matched } = e.result;
  const rows = ordered(issues).map((i: Row) => ({
    label: kindText(i),
    path: pathLabel(i),
    detail: plainDetail(i),
    note: contextText(i).join(" · "),
    extras: reportExtras(i),
  }));
  const w1 = Math.max(0, ...rows.map((r) => r.label.length));
  const w2 = Math.max(0, ...rows.map((r) => r.path.length));
  const lines = [
    `✖ ${headline(e)}${matchedPhrase(matched, issues) ? ` · ${matchedPhrase(matched, issues)}` : ""}`,
    ...rows.flatMap((r) => [`  ${r.label.padEnd(w1)}  ${r.path.padEnd(w2)}  ${r.detail}${r.note ? `   (${r.note})` : ""}`, ...r.extras.map((x) => `      ${x}`)]),
  ];
  if (e.object) {
    const { label, declared, props, builtIn } = e.object;
    lines.push(`  on type: ${label}${declared ? `, declared ${declared.name ? `in ${declared.name} (${path.basename(declared.loc.file)}:${declared.line})` : `at ${path.basename(declared.loc.file)}:${declared.line}`}` : ""}`);
    if (props.length) lines.push("  it has:", ...wrapList(props.map((p) => `${p.name}${p.optional ? "?" : ""}: ${p.type}`)).map((l) => `      ${l}`), ...(builtIn ? [`      plus ${builtIn} built-in members`] : []));
  } else if (sitesPhrase(e)) lines.push(`  ${sitesPhrase(e)}`);
  if (e.result.incomplete) lines.push("  note: analysis incomplete - structure deeper/larger than TypeTangle walks, some problems may be missing");
  if (e.overloaded) lines.push("  note: overloaded call, compared against one overload (TypeScript lists each overload separately)");
  return lines.join("\n");
}
