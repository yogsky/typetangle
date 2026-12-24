import ts from "typescript";
import { TypeDiffer, join, locOf, similarNames, type Alternative, type Issue, type Loc } from "./diff.ts";

/** What TypeTangle knows about the value a property was asked of (TS2339 / TS2551). Everything here is read from the checker. */
export interface ObjectInfo {
  /** Short description of the type: its name, or the first few of its properties. */
  label: string;
  /** Where the type is written down, when it is in the project (not a built-in). */
  declared?: { name?: string; inside?: boolean; loc: Loc; line: number };
  /** The properties the type declares itself. Empty for primitives and built-ins, whose members would only be noise. */
  props: { name: string; type: string; optional: boolean; loc?: Loc }[];
  /** How many members inherited from TypeScript's own library (DOM, ES) are left off that list. */
  builtIn?: number;
}

export interface PropertyAccess {
  objectType: ts.Type;
  name: string;
  /** The expression the property was asked of (`coords` in `coords.x`), when there is one. */
  subject?: string;
}

/** `obj.name` or `{ name } = obj` at this node. Anything else (JSX tags, type positions) is not handled here. */
export function propertyAccessAt(checker: ts.TypeChecker, node: ts.Node): PropertyAccess | undefined {
  const parent = node.parent;
  if (!parent || !(ts.isIdentifier(node) || ts.isPrivateIdentifier(node))) return undefined;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) {
    const objectType = checker.getNonNullableType(checker.getTypeAtLocation(parent.expression));
    return { objectType, name: node.text, subject: parent.expression.getText() };
  }
  if (ts.isBindingElement(parent) && ts.isObjectBindingPattern(parent.parent) && (parent.propertyName ?? parent.name) === node) {
    const pattern = parent.parent;
    const holder = pattern.parent;
    const subject = ts.isVariableDeclaration(holder) && holder.initializer ? holder.initializer.getText() : undefined;
    return { objectType: checker.getNonNullableType(checker.getTypeAtLocation(pattern)), name: node.text, ...(subject ? { subject } : {}) };
  }
  return undefined;
}

const PRIMITIVE = ts.TypeFlags.StringLike | ts.TypeFlags.NumberLike | ts.TypeFlags.BooleanLike | ts.TypeFlags.BigIntLike | ts.TypeFlags.ESSymbolLike;
/** Every object and function has these, so finding one somewhere says nothing. */
const UBIQUITOUS = new Set(["toString", "toLocaleString", "valueOf", "constructor", "hasOwnProperty", "isPrototypeOf", "propertyIsEnumerable", "apply", "call", "bind", "length", "name"]);
const MAX_SCANNED = 400;
const MAX_ALTERNATIVES = 3;

function isTuple(t: ts.Type): t is ts.TypeReference {
  return !!((t as ts.ObjectType).objectFlags & ts.ObjectFlags.Reference) && !!(((t as ts.TypeReference).target?.objectFlags ?? 0) & ts.ObjectFlags.Tuple);
}

function isBuiltIn(program: ts.Program, t: ts.Type): boolean {
  // `window` is `Window & typeof globalThis`: every global there is, which helps nobody.
  if ((t.isIntersection() ? t.types : [t]).some((m) => m.symbol?.name === "globalThis")) return true;
  if ((t as ts.ObjectType).objectFlags & ts.ObjectFlags.Mapped) return false;
  const decls = t.symbol && !t.symbol.name.startsWith("__") ? t.symbol.declarations : undefined;
  return !!decls?.length && decls.every((d) => program.isSourceFileDefaultLibrary(d.getSourceFile()));
}

/** Declared only by TypeScript's library: `classList` on your element type is not something you got wrong. */
function fromLib(program: ts.Program, p: ts.Symbol): boolean {
  return !!p.declarations?.length && p.declarations.every((d) => program.isSourceFileDefaultLibrary(d.getSourceFile()));
}

/** Properties that code outside the class could actually read. */
function visibleProps(checker: ts.TypeChecker, t: ts.Type): ts.Symbol[] {
  return checker
    .getPropertiesOfType(t)
    .filter((p) => !p.name.startsWith("__@") && !p.name.includes("#") && !(p.valueDeclaration && ts.getCombinedModifierFlags(p.valueDeclaration) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)));
}

function declaredAt(program: ts.Program, type: ts.Type): ObjectInfo["declared"] {
  const symbols = [type.aliasSymbol, type.symbol, ...(type.isIntersection() ? type.types.flatMap((m) => [m.aliasSymbol, m.symbol]) : [])];
  for (const symbol of symbols) {
    const decl = symbol?.declarations?.[0];
    if (!decl || program.isSourceFileDefaultLibrary(decl.getSourceFile()) || ts.isSourceFile(decl)) continue;
    // A type written inline (`(props: { ... }) => void`) is best named by the declaration it is written inside.
    const owner = ts.findAncestor(decl, (n) => ts.isTypeAliasDeclaration(n) || ts.isInterfaceDeclaration(n) || ts.isClassDeclaration(n)) as ts.NamedDeclaration | undefined;
    const sf = decl.getSourceFile();
    const at = (decl as ts.NamedDeclaration).name ?? decl;
    const start = at.getStart(sf);
    const name = owner?.name?.getText();
    // "doesn't exist on `Callback`" would be false for an object written inside `Callback`.
    return { ...(name ? { name, ...(owner !== decl ? { inside: true } : {}) } : {}), loc: { file: sf.fileName, start, end: at.getEnd() }, line: sf.getLineAndCharacterOfPosition(start).line + 1 };
  }
  return undefined;
}

export function describeObject(program: ts.Program, type: ts.Type): ObjectInfo {
  const checker = program.getTypeChecker();
  const differ = new TypeDiffer(checker, program);
  let props: ObjectInfo["props"] = [];
  let builtIn = 0;
  if (isTuple(type)) {
    const labels = (type.target as ts.TupleType).labeledElementDeclarations;
    props = checker.getTypeArguments(type).map((element, i) => {
      const label = labels?.[i]?.name?.getText();
      return { name: `[${i}]${label ? ` ${label}` : ""}`, type: differ.short(element), optional: false };
    });
  } else if (!(type.flags & PRIMITIVE) && !isBuiltIn(program, type)) {
    const all = visibleProps(checker, type);
    const own = all.filter((p) => !fromLib(program, p));
    builtIn = all.length - own.length;
    props = own.map((p) => {
      const loc = locOf(p);
      return { name: p.name, type: differ.short(checker.getTypeOfSymbol(p)), optional: !!(p.flags & ts.SymbolFlags.Optional), ...(loc ? { loc } : {}) };
    });
  }
  const written = checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation);
  const named = type.aliasSymbol ?? (type.symbol && !type.symbol.name.startsWith("__") ? type.symbol : undefined);
  const moduleFile = type.symbol?.declarations?.find(ts.isSourceFile)?.fileName;
  const thisClass = type.flags & ts.TypeFlags.TypeParameter ? checker.getBaseConstraintOfType(type)?.symbol?.name : undefined;
  const label = moduleFile
    ? `module ${moduleFile.split("/").pop()}`
    : written === "this" && thisClass
      ? thisClass
      : written.length <= 48
      ? written
      : named
        ? named.name
        : props.length && !isTuple(type)
          ? `{ ${props.slice(0, 3).map((p) => p.name).join(", ")}${props.length > 3 ? ", …" : ""} }`
          : differ.short(type);
  const declared = declaredAt(program, type);
  // "`Settings`, declared in `Settings`" says one thing twice.
  if (declared?.name === label) delete declared.name;
  return { label, props, ...(declared ? { declared } : {}), ...(builtIn ? { builtIn } : {}) };
}

/** `accumulatedChange` -> ["accumulated", "change"]. */
const words = (name: string) => name.split(/(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])|[_\-.]+/).filter(Boolean).map((w) => w.toLowerCase());
const wordKey = (w: string[]) => [...w].sort().join(" ");

/** Close enough to offer. A short word that merely occurs inside a long name (`type` in `customType`) is not. */
function nearSpelling(a: string, b: string): boolean {
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  const contained = long.toLowerCase().includes(short.toLowerCase());
  return similarNames(a, b) && (!contained || short.length * 2 >= long.length);
}

interface Nested {
  path: string;
  type: ts.Type;
  segments: string[];
  sym: ts.Symbol;
  /** This property itself may be undefined or null. */
  optional: boolean;
  /** This one or one it sits in may be. */
  unsure: boolean;
}

const scans = new WeakMap<ts.Type, Nested[]>();

/** The type's own properties and those one level further in, nearest first. */
function nestedProps(program: ts.Program, type: ts.Type): Nested[] {
  const known = scans.get(type);
  if (known) return known;
  const checker = program.getTypeChecker();
  let scanned = 0;
  const nested: Nested[] = [];
  const own = (t: ts.Type) => visibleProps(checker, t).filter((p) => !fromLib(program, p));
  const nullable = (t: ts.Type) => t.isUnion() && t.types.some((m) => m.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null));
  const walk = (props: ts.Symbol[], prefix: string, segments: string[], depth: number, inUnsure: boolean) => {
    for (const p of props) {
      if (++scanned > MAX_SCANNED) return;
      const declared = checker.getTypeOfSymbol(p);
      const inner = checker.getNonNullableType(declared);
      const here = join(prefix, p.name);
      const path = [...segments, p.name];
      const optional = nullable(declared);
      const unsure = inUnsure || optional || !!(p.flags & ts.SymbolFlags.Optional);
      nested.push({ path: here, type: inner, segments: path, sym: p, optional, unsure });
      if (depth < 2 && !(inner.flags & PRIMITIVE) && !isBuiltIn(program, inner) && !inner.getCallSignatures().length && !inner.isUnion()) walk(own(inner), here, path, depth + 1, unsure);
    }
  };
  walk(own(type), "", [], 1, false);
  nested.sort((a, b) => a.segments.length - b.segments.length);
  scans.set(type, nested);
  return nested;
}

function sameNamePlaces(checker: ts.TypeChecker, nested: Nested[], name: string): { holder: Nested; sym: ts.Symbol }[] {
  if (UBIQUITOUS.has(name)) return [];
  return nested.flatMap((holder) => {
    const sym = holder.type.getCallSignatures().length ? undefined : checker.getPropertyOfType(checker.getApparentType(holder.type), name);
    return sym ? [{ holder, sym }] : [];
  });
}

/**
 * The one place inside `source` that has the property `wanted` of `target` is missing: same name, a type that fits, always
 * there, nowhere else to confuse it with, and not a place where `target` asks for that property anyway. Still only a
 * statement of where it is, not of what the reader meant.
 */
export function soleLocation(program: ts.Program, source: ts.Type, target: ts.Type, wanted: ts.Symbol): Alternative | undefined {
  const checker = program.getTypeChecker();
  const { name } = wanted;
  if (source.isUnion() || isTuple(source) || source.flags & PRIMITIVE || isBuiltIn(program, source)) return undefined;
  const places = sameNamePlaces(checker, nestedProps(program, source), name);
  if (places.length !== 1) return undefined;
  const { holder, sym } = places[0]!;
  const type = checker.getTypeOfSymbol(sym);
  if (holder.unsure || type.flags & ts.TypeFlags.Any || !checker.isTypeAssignableTo(type, checker.getTypeOfSymbol(wanted))) return undefined;
  let there: ts.Type | undefined = target;
  for (const segment of [...holder.segments, name]) {
    const next: ts.Symbol | undefined = there && checker.getPropertyOfType(checker.getNonNullableType(there), segment);
    there = next && checker.getTypeOfSymbol(next);
  }
  if (there) return undefined;
  const loc = locOf(sym);
  return { path: join(holder.path, name), type: new TypeDiffer(checker, program).short(type), basis: "same-name", ...(loc ? { loc } : {}) };
}

/**
 * Where else the property might be. "same-name" hits are facts (that property is there); everything else is a guess from
 * spelling and is labelled as one wherever it is shown. Nothing here claims two things are related.
 */
function alternativesFor(program: ts.Program, type: ts.Type, name: string, native: string): Alternative[] {
  const checker = program.getTypeChecker();
  const differ = new TypeDiffer(checker, program);
  const out: Alternative[] = [];
  const add = (path: string, t: ts.Type, basis: Alternative["basis"], sym?: ts.Symbol) => {
    if (out.some((a) => a.path === path) || out.filter((a) => a.basis === basis).length >= MAX_ALTERNATIVES) return;
    const decl = sym?.declarations?.[0];
    const loc = decl && !program.isSourceFileDefaultLibrary(decl.getSourceFile()) ? locOf(sym) : undefined;
    out.push({ path, type: differ.short(t), basis, ...(loc ? { loc } : {}) });
  };

  const suggested = /Did you mean '([^']+)'\?/.exec(native)?.[1];
  if (suggested) {
    const sym = checker.getPropertyOfType(type, suggested);
    if (sym) add(suggested, checker.getTypeOfSymbol(sym), "typescript", sym);
  }

  if (isTuple(type)) {
    const labels = (type.target as ts.TupleType).labeledElementDeclarations;
    checker.getTypeArguments(type).forEach((element, i) => {
      if (labels?.[i]?.name?.getText() === name) add(`[${i}]`, element, "same-name");
    });
    return out;
  }
  if (type.flags & PRIMITIVE || isBuiltIn(program, type)) return out;

  const wanted = wordKey(words(name));
  const compound = words(name).length > 1;
  const nested = nestedProps(program, type);

  // 1. A property of exactly this name, one or two levels down.
  for (const { holder: n, sym } of sameNamePlaces(checker, nested, name)) add(`${n.path}${n.optional ? "?" : ""}.${name}`, checker.getTypeOfSymbol(sym), "same-name", sym);
  // 2. The same words in another arrangement (`accumulatedChange` / `change.accumulated`), or a near spelling.
  const reworded = compound ? nested.filter((n) => wordKey(n.segments.flatMap(words)) === wanted) : [];
  for (const n of reworded) add(n.path, n.type, "similar-name", n.sym);
  for (const n of nested) {
    // `change` adds nothing next to `change.accumulated`, which matches more of the name.
    const other = n.segments[0]!;
    if (n.segments.length === 1 && nearSpelling(name, other) && !reworded.some((r) => r.segments[0] === other)) add(n.path, n.type, "similar-name", n.sym);
  }
  return out;
}

/**
 * `ok === true`: a test that holds for every member in `has` and for none in `lacks`. It needs a property that all of them
 * always carry with literal values, and the values must not overlap; otherwise the statement would be false for some value.
 */
function tellsApart(checker: ts.TypeChecker, has: ts.Type[], lacks: ts.Type[]): string | undefined {
  const literal = ts.TypeFlags.StringLiteral | ts.TypeFlags.NumberLiteral | ts.TypeFlags.BooleanLiteral;
  /** By value at run time, so an enum member and the number it stands for count as the same. */
  const values = (t: ts.Type, name: string): Map<string, string> | undefined => {
    const sym = checker.getPropertyOfType(t, name);
    if (!sym || sym.flags & ts.SymbolFlags.Optional) return undefined;
    const type = checker.getTypeOfSymbol(sym);
    const each = type.isUnion() ? type.types : [type];
    if (!each.every((m) => m.flags & literal)) return undefined;
    return new Map(each.map((m) => [m.isStringLiteral() || m.isNumberLiteral() ? JSON.stringify(m.value) : checker.typeToString(m), checker.typeToString(m)]));
  };
  if (!has.length || !lacks.length) return undefined;
  for (const { name } of checker.getPropertiesOfType(has[0]!)) {
    const [mine, theirs] = [has, lacks].map((list) => {
      const all = list.map((t) => values(t, name));
      return all.every((v) => v !== undefined) ? new Map(all.flatMap((v) => [...v!])) : undefined;
    });
    if (!mine || !theirs || [...mine.keys()].some((k) => theirs.has(k))) continue;
    const label = join("", name);
    if (mine.size <= 2) return `${label} === ${[...mine.values()].join(" or ")}`;
    if (theirs.size === 1) return `${label} !== ${[...theirs.values()][0]}`;
  }
  return undefined;
}

/** One missing property. Returns undefined when TypeTangle would have nothing beyond TypeScript's own sentence. */
export function missingProperty(program: ts.Program, access: PropertyAccess, native: string, info: ObjectInfo): Issue | undefined {
  const checker = program.getTypeChecker();
  const type = access.objectType;
  if (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Never)) return undefined;
  const alternatives = alternativesFor(program, type, access.name, native);
  let onMembers: Issue["onMembers"];
  if (type.isUnion()) {
    const differ = new TypeDiffer(checker, program);
    const having = type.types.filter((m) => checker.getPropertyOfType(m, access.name));
    const lacking = type.types.filter((m) => !having.includes(m));
    const when = tellsApart(checker, having, lacking);
    if (having.length) onMembers = { has: having.map((m) => differ.unionLabel(m)), lacks: lacking.map((m) => differ.unionLabel(m)), ...(when ? { when } : {}) };
  }
  if (!info.props.length && !alternatives.length && !onMembers) return undefined;
  return { path: access.name, kind: "no-property", expected: info.label, ...(alternatives.length ? { alternatives } : {}), ...(onMembers ? { onMembers } : {}) };
}
