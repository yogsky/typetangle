import ts from "typescript";
import { soleLocation } from "./property.ts";

export type IssueKind = "missing" | "wrong-type" | "maybe-undefined" | "unknown-prop" | "rename" | "no-property";

/** A place in a source file (absolute path, character offset) the user can jump to. */
export interface Loc {
  file: string;
  start: number;
  /** End of the declaration's name, so a hover position can be matched to the property. */
  end?: number;
}

/** One constituent of a union, as it appears in a grouped row. */
export interface UnionMember {
  label: string;
  /** `status: "ok"`, when one property alone tells the members apart and the label is a whole object. */
  short?: string;
  /** Where this member (or its offending property) is declared, when it has a place of its own. */
  loc?: Loc;
}

/** A set of union members one row stands for, because they all fail in exactly the same way. */
export interface UnionGroup {
  /** The union's own name (`ShortcutName`), when it has one. */
  name?: string;
  /** Where that name is declared. */
  decl?: Loc;
  /** The whole union written out, fitting members included. */
  type?: string;
  /** How many members the union has, including the ones that fit or fail differently. */
  size: number;
  members: UnionMember[];
  /** The one property of the required object whose type is this very union: the value belongs in there. */
  fits?: string;
}

/** A property that exists (or might be meant) where the code asked for one that does not. */
export interface Alternative {
  path: string;
  type: string;
  loc?: Loc;
  /**
   * "same-name": a property of exactly that name really exists at `path` (a checked fact, not a claim that it is the one meant).
   * "similar-name" and "typescript": guessed from spelling only.
   */
  basis: "same-name" | "similar-name" | "typescript";
}

export interface Issue {
  /** Dotted path from the root, e.g. `items[].price`. Empty string = the root value itself. */
  path: string;
  kind: IssueKind;
  /**
   * True when the finding is about a value handed *to* the reader's code (a parameter, at any odd nesting depth).
   * The comparison runs the other way round there: `expected` is what their code accepts and `actual` is what it is given.
   */
  input?: boolean;
  /** What a root-level value is called (`options`, `width`), for rows with no property path of their own. */
  subject?: string;
  expected: string;
  actual?: string;
  /** Extra context, e.g. which union member the value was matched against. */
  note?: string;
  /** Where the expected property is declared (in the target type). */
  target?: Loc;
  /** Where the offending property is declared (usually in the user's object literal or source type). */
  source?: Loc;
  /** The top-level property this problem sits under (for jumping from a group heading). */
  parent?: { source?: Loc; target?: Loc };
  /** The members that are themselves the mismatched value. */
  union?: UnionGroup;
  /** The members that each contain this same problem somewhere inside (`id` wrong in two of three shapes). */
  within?: UnionGroup;
  /**
   * Which variants of the value's union this was found in, when that is all that sets the row apart from another one about
   * the same property. `at` is where the union is; rows are only comparable when it is the same.
   */
  variant?: { at: string; size: number; labels: string[] };
  /** `missing` only: properties on the value whose names resemble this one but whose types do not fit. Not a claim that they are related. */
  lookalikes?: string[];
  /** The unabbreviated types, so two different ones that both shorten to `{…}` are never grouped. */
  full?: { expected: string; actual: string };
  /** `no-property` only: every place in the file that asks for this property. */
  uses?: { start: number; length: number; line: number }[];
  /** Where else the property is. On a `missing` row it is a single "same-name" place whose type fits (checked, see `soleLocation`). */
  alternatives?: Alternative[];
  /** `no-property` on a union only: which members do and do not have the property. */
  onMembers?: {
    has: string[];
    lacks: string[];
    /** `ok === true`: a condition that is true for exactly the members that have the property. Absent when there is none. */
    when?: string;
  };
}

export function locOf(sym: ts.Symbol | undefined): Loc | undefined {
  const decl = sym?.declarations?.[0];
  if (!decl) return undefined;
  const named = (decl as ts.NamedDeclaration).name ?? decl;
  const sf = decl.getSourceFile();
  return { file: sf.fileName, start: named.getStart(sf), end: named.getEnd() };
}

export interface DiffResult {
  issues: Issue[];
  /** Number of sub-values that were compared and were fine. */
  matched: number;
  /** True when the issue cap stopped the walk early. */
  truncated: boolean;
  /** True when part of the structure was not walked (issue cap or depth cap), so the list may be missing problems. */
  incomplete: boolean;
}

const MAX_DEPTH = 40;
/** Upper bound on compared (source, target) pairs, so a pathological generic expansion cannot stall the editor. */
const MAX_WORK = 30000;
/** Past this many missing properties between two named interfaces/classes, report one wrong-type instead of a list. */
const NAMED_COLLAPSE_AT = 8;
const MAX_ISSUES = 60;
const MAX_MEMBER_NOTE = 48;

const PLAIN_ID = /^[A-Za-z_$][\w$]*$/;
/** Symbol-keyed members carry an internal name like `__@sym@208`; show them the way they are written in the code. */
function symbolLabel(sym: ts.Symbol): string | undefined {
  if (!sym.name.startsWith("__@")) return undefined;
  const decl = (sym.valueDeclaration ?? sym.declarations?.[0]) as { name?: ts.Node } | undefined;
  if (decl?.name && ts.isComputedPropertyName(decl.name)) return `[${decl.name.expression.getText()}]`;
  const m = /^__@(\w+)@\d+$/.exec(sym.name);
  return m ? `[Symbol.${m[1]}]` : undefined;
}
export const join = (path: string, name: string) =>
  PLAIN_ID.test(name) ? (path ? `${path}.${name}` : name) : `${path}[${JSON.stringify(name)}]`;

/**
 * Walks a source type against a target type using the real TypeScript checker and
 * reports the *leaf* reasons the source is not assignable, instead of TypeScript's
 * nested "Type A is not assignable to type B. Types of property ..." chain.
 */
export class TypeDiffer {
  private issues: Issue[] = [];
  private matched = 0;
  private truncated = false;
  private depthLimited = false;
  private work = 0;
  /** How many parameter positions deep the comparison is; each one reverses who supplies and who accepts. */
  private inputs = 0;
  private inProgress = new Map<ts.Type, Set<ts.Type>>();
  /** The source/target property currently being compared, so issues can point at their declarations. */
  private cur: { s?: ts.Symbol; t?: ts.Symbol } = {};
  private top: { s?: ts.Symbol; t?: ts.Symbol } = {};
  /** While one member of a union target is compared: the members TypeScript would look for the value's own properties in. */
  private variants?: { source: ts.Type; types: ts.Type[] };
  /** The expression that produced the source value being compared, when it was written in code (so array literals can report element indexes). */
  private node?: ts.Expression;

  constructor(
    private readonly checker: ts.TypeChecker,
    private readonly program: ts.Program,
  ) {}

  static run(program: ts.Program, source: ts.Type, target: ts.Type, rootPath = "", rootNode?: ts.Node): DiffResult {
    const differ = new TypeDiffer(program.getTypeChecker(), program);
    differ.node = rootNode && ts.isExpression(rootNode) ? differ.written(rootNode) : undefined;
    differ.diff(source, target, rootPath, 0);
    return { issues: finish(differ.issues), matched: differ.matched, truncated: differ.truncated, incomplete: differ.truncated || differ.depthLimited };
  }

  /** Diffs several (source, target) pairs, each under its own root path, into one report. */
  static runMany(
    program: ts.Program,
    parts: { source: ts.Type; target: ts.Type; path: string; sourceSym?: ts.Symbol; targetSym?: ts.Symbol; node?: ts.Expression }[],
    extra: (differ: TypeDiffer) => Issue[] = () => [],
  ): DiffResult {
    const differ = new TypeDiffer(program.getTypeChecker(), program);
    for (const p of parts) {
      // Lets the issues from this pair point at where the value was written (e.g. the JSX attribute).
      differ.cur = { s: p.sourceSym, t: p.targetSym };
      differ.top = differ.cur;
      differ.node = p.node ? differ.written(p.node) : undefined;
      differ.diff(p.source, p.target, p.path, 0);
      differ.node = undefined;
      differ.cur = {};
      differ.top = {};
    }
    for (const issue of extra(differ)) differ.push(issue);
    return { issues: finish(differ.issues), matched: differ.matched, truncated: differ.truncated, incomplete: differ.truncated || differ.depthLimited };
  }

  // ---------------------------------------------------------------- helpers

  private ok(source: ts.Type, target: ts.Type) {
    return this.checker.isTypeAssignableTo(source, target);
  }

  short(t: ts.Type): string {
    const full = this.checker.typeToString(t, undefined, ts.TypeFormatFlags.NoTruncation);
    if (full.length <= 64) return full;
    if (t.aliasSymbol) return t.aliasSymbol.name;
    const name = t.symbol?.name;
    if (name && !name.startsWith("__")) return name;
    const sig = t.getCallSignatures()[0];
    if (sig) return `(…) => ${this.short(sig.getReturnType())}`;
    if (t.isUnion()) {
      const parts = t.types.map((m) => this.short(m));
      const joined = parts.join(" | ");
      return joined.length <= 64 ? joined : `${parts.slice(0, 3).join(" | ")} | …(+${parts.length - 3})`;
    }
    return "{…}";
  }

  /** Names a union member by its discriminant when it has one: `{ type: "item/add", … }` instead of `{…}`. */
  private memberLabel(t: ts.Type): string {
    const short = this.short(t);
    if (short !== "{…}") return short;
    for (const p of this.checker.getPropertiesOfType(t)) {
      const pt = this.checker.getTypeOfSymbol(p);
      if (pt.isStringLiteral()) return `${p.name} ${JSON.stringify(pt.value)}`;
    }
    return short;
  }

  private isObjectLike(t: ts.Type): boolean {
    // `string & {}` (a common "branded string" trick) is an intersection but behaves like a primitive.
    if (t.isIntersection()) return t.types.every((m) => this.isObjectLike(m));
    return (t.flags & ts.TypeFlags.Object) !== 0;
  }

  /**
   * `ZodObject<...>` against `ZodType<Customer, Def, Customer>`: the source is a subclass of the target's generic.
   * Walk its base types, substituting type parameters, to find what it passes up as `Output` / `Input`.
   * Arguments that are not a bare type parameter in the base clause (`ZodObjectDef<T>`) are skipped.
   */
  private baseArguments(source: ts.Type, target: ts.Type) {
    const isRef = (t: ts.Type): t is ts.TypeReference => !!(t.flags & ts.TypeFlags.Object) && !!((t as ts.ObjectType).objectFlags & ts.ObjectFlags.Reference);
    if (!isRef(source) || !isRef(target) || source.target === target.target) return undefined;
    const checker = this.checker;
    const walk = (ref: ts.TypeReference, actual: readonly ts.Type[], depth: number): (ts.Type | undefined)[] | undefined => {
      if (depth > 6) return undefined;
      const generic = ref.target as ts.InterfaceType;
      const params = generic.typeParameters ?? [];
      const subst = new Map<ts.Type, ts.Type>(params.map((p, i) => [p, actual[i]!] as [ts.Type, ts.Type]));
      for (const base of checker.getBaseTypes(generic)) {
        if (!isRef(base)) continue;
        const baseArgs = checker.getTypeArguments(base).map((a) => subst.get(a));
        if (base.target === target.target) return baseArgs;
        const deeper = walk(base, baseArgs.map((a, i) => a ?? checker.getTypeArguments(base)[i]!), depth + 1);
        if (deeper) return deeper;
      }
      return undefined;
    };
    const found = walk(source, checker.getTypeArguments(source), 0);
    if (!found) return undefined;
    const tArgs = checker.getTypeArguments(target);
    const names = ((target.target as ts.InterfaceType).typeParameters ?? []).map((p) => p.symbol.name);
    const pairs: [ts.Type, ts.Type][] = [];
    const labels: (string | undefined)[] = [];
    found.forEach((a, i) => {
      const t = tArgs[i];
      if (!a || !t || a.flags & ts.TypeFlags.TypeParameter || t.flags & ts.TypeFlags.TypeParameter) return;
      if (pairs.some(([ps, pt]) => ps === a && pt === t)) return;
      pairs.push([a, t]);
      labels.push(names[i]);
    });
    return pairs.length ? { pairs, names: labels, isReference: true, tuple: false } : undefined;
  }

  /** Pairs up the type arguments of two instantiations of the same generic (alias or interface/class). */
  private genericArguments(source: ts.Type, target: ts.Type) {
    let sArgs: readonly ts.Type[] | undefined;
    let tArgs: readonly ts.Type[] | undefined;
    let names: (string | undefined)[] = [];
    let isReference = false;
    if (source.aliasSymbol && source.aliasSymbol === target.aliasSymbol && source.aliasTypeArguments && target.aliasTypeArguments) {
      sArgs = source.aliasTypeArguments;
      tArgs = target.aliasTypeArguments;
      const decl = source.aliasSymbol.declarations?.find(ts.isTypeAliasDeclaration);
      names = decl?.typeParameters?.map((p) => p.name.text) ?? [];
      // Record<K, V>: the value type is what the reader cares about, shown as `path[key]`
      if (source.aliasSymbol.name === "Record" && names.length === 2) names = ["", "[key]"];
    } else {
      const sRef = source as ts.TypeReference;
      const tRef = target as ts.TypeReference;
      if (
        source.flags & ts.TypeFlags.Object &&
        target.flags & ts.TypeFlags.Object &&
        sRef.objectFlags & ts.ObjectFlags.Reference &&
        tRef.objectFlags & ts.ObjectFlags.Reference &&
        sRef.target === tRef.target
      ) {
        sArgs = this.checker.getTypeArguments(sRef);
        tArgs = this.checker.getTypeArguments(tRef);
        isReference = true;
        const isTuple = (sRef.target.objectFlags & ts.ObjectFlags.Tuple) !== 0;
        const transparent = source.symbol?.name === "Promise" || source.symbol?.name === "PromiseLike";
        names = sArgs.map((_, i) => (isTuple ? `${i}` : transparent ? "" : (sRef.target as ts.GenericType).typeParameters?.[i]?.symbol.name));
        if (isTuple) {
          // tuples are indexed, not named: `path[0]`
          return { pairs: sArgs.map((a, i) => [a, tArgs![i]!] as [ts.Type, ts.Type]), names: names.map((n) => `${n}`), isReference, tuple: true };
        }
      }
    }
    if (!sArgs || !tArgs) return undefined;
    // Defaults often repeat an earlier argument (Control<T, any, T>): report each distinct difference once.
    const pairs: [ts.Type, ts.Type][] = [];
    const keptNames: (string | undefined)[] = [];
    sArgs.forEach((s, i) => {
      const t = tArgs![i];
      if (!t) return;
      if (pairs.some(([ps, pt]) => ps === s && pt === t)) return;
      pairs.push([s, t]);
      keptNames.push(names[i]);
    });
    return { pairs, names: keptNames, isReference, tuple: false };
  }

  private isFromDefaultLib(t: ts.Type) {
    // Only *named* lib types (Date, RegExp, ...) are opaque. Mapped and anonymous types that merely live in lib.d.ts
    // (Readonly<T>, Pick<T, K>, Record<K, V>, ...) are ordinary shapes we can walk.
    if ((t as ts.ObjectType).objectFlags & ts.ObjectFlags.Mapped) return false;
    if (!t.symbol || t.symbol.name.startsWith("__")) return false;
    const decls = t.symbol?.declarations;
    return !!decls?.length && decls.every((d) => this.program.isSourceFileDefaultLibrary(d.getSourceFile()));
  }

  private isTuple(t: ts.Type): boolean {
    return !!((t as ts.ObjectType).objectFlags & ts.ObjectFlags.Reference) && !!(((t as ts.TypeReference).target?.objectFlags ?? 0) & ts.ObjectFlags.Tuple);
  }

  private arrayElement(t: ts.Type): ts.Type | undefined {
    const name = t.symbol?.name;
    if ((name === "Array" || name === "ReadonlyArray") && (t as ts.ObjectType).objectFlags & ts.ObjectFlags.Reference) {
      return this.checker.getTypeArguments(t as ts.TypeReference)[0];
    }
    return undefined;
  }

  /** The expression a value was written as, looking through parentheses, `as`, `satisfies` and a `const` that holds it. */
  private written(e: ts.Expression): ts.Expression | undefined {
    for (let n: ts.Expression = e, hops = 0; hops < 6; hops++) {
      if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isNonNullExpression(n) || ts.isTypeAssertionExpression(n)) {
        n = n.expression;
      } else if (ts.isIdentifier(n)) {
        const d = this.checker.getSymbolAtLocation(n)?.valueDeclaration;
        if (!d || !ts.isVariableDeclaration(d) || !d.initializer || !(ts.getCombinedNodeFlags(d) & ts.NodeFlags.Const)) return undefined;
        n = d.initializer;
      } else return n;
    }
    return undefined;
  }

  /** The expression written for a property: `items: [...]`, or `{ items }` pointing at a const. */
  private writtenFor(sym: ts.Symbol): ts.Expression | undefined {
    const d = sym.valueDeclaration;
    if (!d) return undefined;
    if (ts.isPropertyAssignment(d)) return this.written(d.initializer);
    if (ts.isShorthandPropertyAssignment(d)) {
      const target = this.checker.getShorthandAssignmentValueSymbol(d)?.valueDeclaration;
      return target && ts.isVariableDeclaration(target) && target.initializer && ts.getCombinedNodeFlags(target) & ts.NodeFlags.Const ? this.written(target.initializer) : undefined;
    }
    return undefined;
  }

  /**
   * An array written as a literal is compared element by element, so each problem says which element it is in (`items[2].price`)
   * and a missing property in one element is not blurred into a union of all of them. Returns false when the source is not a
   * plain literal (spreads shift the indexes) or nothing was wrong per element, leaving the generic array comparison to run.
   */
  private diffArrayLiteral(path: string, targetElement: ts.Type, depth: number): boolean {
    const lit = this.node && ts.isArrayLiteralExpression(this.node) ? this.node : undefined;
    if (!lit || lit.elements.length === 0 || lit.elements.some((el) => ts.isSpreadElement(el) || ts.isOmittedExpression(el))) return false;
    const matched = this.matched;
    const outer = this.node;
    // Problems are grouped as they appear, so a list of hundreds of bad rows never reaches the issue cap one by one.
    const groups = new Map<string, Issue[]>();
    const generic = (p: string) => `${path}[]${p.slice(p.indexOf("]", path.length) + 1)}`;
    lit.elements.forEach((el, i) => {
      const start = this.issues.length;
      this.node = this.written(el);
      this.diff(this.checker.getTypeAtLocation(el), targetElement, `${path}[${i}]`, depth + 1);
      for (const issue of this.issues.splice(start)) {
        const key = [generic(issue.path), issue.kind, issue.expected, issue.actual, issue.note, ...memberLabels(issue)].join("\u0000");
        groups.set(key, [...(groups.get(key) ?? []), issue]);
      }
    });
    this.node = outer;
    if (groups.size === 0) {
      this.matched = matched;
      return false;
    }
    // The same problem in many elements (every row of a list lacks `id`) is one finding, not hundreds.
    for (const list of groups.values()) {
      if (list.length <= 3) for (const i of list) this.push(i);
      else this.push({ ...list[0]!, path: generic(list[0]!.path), note: [list[0]!.note, `in ${list.length} of ${lit.elements.length} elements`].filter(Boolean).join(" · ") });
    }
    return true;
  }

  private fullTypes(source: ts.Type, target: ts.Type) {
    const full = (t: ts.Type) => this.checker.typeToString(t, undefined, ts.TypeFormatFlags.NoTruncation);
    return { expected: full(target), actual: full(source) };
  }

  /** A union member written so it can be told from its siblings; never the bare `{…}` when something better exists. */
  unionLabel(t: ts.Type): string {
    const full = () => this.checker.typeToString(t, undefined, ts.TypeFormatFlags.NoTruncation);
    if (t.isLiteral()) return full();
    const label = this.memberLabel(t);
    if (label !== "{…}") return label;
    const text = full();
    return text.length > 100 ? `${text.slice(0, 99)}…` : text;
  }

  /** `status: "ok"` for each member, when a single property with a distinct literal value tells them all apart. */
  private discriminants(types: readonly ts.Type[]): Map<ts.Type, string> | undefined {
    const checker = this.checker;
    if (types.length < 2 || !types.every((t) => this.isObjectLike(t))) return undefined;
    const unit = ts.TypeFlags.StringLiteral | ts.TypeFlags.NumberLiteral | ts.TypeFlags.BooleanLiteral;
    for (const p of checker.getPropertiesOfType(types[0]!)) {
      const values = types.map((t) => {
        const sym = checker.getPropertyOfType(t, p.name);
        const value = sym && !(sym.flags & ts.SymbolFlags.Optional) ? checker.getTypeOfSymbol(sym) : undefined;
        return value && value.flags & unit ? checker.typeToString(value) : undefined;
      });
      if (values.every((v) => v !== undefined) && new Set(values).size === values.length) return new Map(types.map((t, i) => [t, `${p.name}: ${values[i]}`]));
    }
    return undefined;
  }

  private declaredAt(sym: ts.Symbol | undefined): Loc | undefined {
    const decl = sym?.declarations?.[0];
    return decl && !this.program.isSourceFileDefaultLibrary(decl.getSourceFile()) ? locOf(sym) : undefined;
  }

  /**
   * Compares each member of a union on its own, then folds members that fail identically into one row.
   * A hundred string literals that all miss the same object type are one finding with a hundred names, not a hundred
   * rows. Anything that differs (path, kind, value, expected type or its declaration) stays a row of its own.
   */
  private diffUnionSource(source: ts.UnionType, target: ts.Type, path: string, depth: number, note?: string) {
    // `boolean` is `true | false` underneath; say it once instead of one row per half.
    const halves = source.types.filter((m) => m.flags & ts.TypeFlags.BooleanLiteral);
    const mergeBoolean = halves.length === 2 && halves.every((m) => !this.ok(m, target));
    const size = source.types.length - (mergeBoolean ? 1 : 0);
    const groups = new Map<string, { issue: Issue; self: boolean; types: Set<ts.Type>; members: UnionMember[] }>();
    let booleanDone = false;
    const told = this.discriminants(source.types);
    for (const member of source.types) {
      const start = this.issues.length;
      const isHalf = mergeBoolean && (member.flags & ts.TypeFlags.BooleanLiteral) !== 0;
      let label: string;
      let memberNote: string;
      if (isHalf) {
        if (booleanDone) continue;
        booleanDone = true;
        label = "boolean";
        memberNote = "when boolean";
        this.report({ path, kind: "wrong-type", expected: this.short(target), actual: "boolean", full: { expected: this.fullTypes(member, target).expected, actual: "boolean" }, note: size > 1 ? memberNote : note });
      } else if (this.ok(member, target)) {
        this.matched++;
        continue;
      } else {
        label = this.unionLabel(member);
        memberNote = `when ${told?.get(member) ?? this.short(member)}`;
        this.diff(member, target, path, depth + 1, memberNote);
      }
      // Taken off the list member by member, so a large union never runs into the issue cap before it is grouped.
      for (const issue of this.issues.splice(start)) {
        const self = issue.path === path && issue.kind === "wrong-type";
        const shared = issue.note === memberNote ? undefined : issue.note;
        const key = [issue.path, issue.kind, issue.full?.expected ?? issue.expected, shared, issue.target?.file, issue.target?.start, self ? "" : (issue.full?.actual ?? issue.actual), ...memberLabels(issue)].join("\u0000");
        const loc = (self ? undefined : issue.source) ?? this.declaredAt(member.aliasSymbol ?? member.symbol);
        const short = told?.get(member);
        const entry: UnionMember = { label, ...(short ? { short } : {}), ...(loc ? { loc } : {}) };
        const group = groups.get(key);
        if (!group) groups.set(key, { issue, self, types: new Set([member]), members: [entry] });
        else if (!group.types.has(member)) {
          group.types.add(member); // by identity: two members can print the same and still be two
          group.members.push(entry);
        }
      }
    }
    const named = source.aliasSymbol ?? source.symbol;
    const name = named && !named.name.startsWith("__") && named.name !== "boolean" ? named.name : undefined;
    const decl = name ? this.declaredAt(named) : undefined;
    for (const { issue: found, self, members } of groups.values()) {
      // Found inside a union within a variant: which variants it applies to takes more than one list to say.
      const { variant: inner, ...rest } = found;
      const plain = !self && size > 1 && !inner && !found.within && (!found.note || found.note.startsWith("when "));
      const issue: Issue = plain ? { ...rest, variant: { at: path, size, labels: members.map((m) => m.short ?? m.label) } } : rest;
      // One failing member of a larger union is still a union that partly fails: "actual" has to stay the whole type.
      if (members.length === 1 && !(self && size > 1)) {
        // A problem inside one member only: say which one, or the path reads as if it applied to all of them.
        // Only a short name is worth repeating on every row.
        const only = members[0]!.short ?? members[0]!.label;
        this.push(self || issue.note || size < 2 || only.length > MAX_MEMBER_NOTE ? issue : { ...issue, note: `when ${only}` });
        continue;
      }
      const shared = issue.note?.startsWith("when ") ? undefined : issue.note;
      const type = this.checker.typeToString(source, undefined, ts.TypeFormatFlags.NoTruncation);
      const fits = self && name ? this.belongsIn(source, target) : undefined;
      const group: UnionGroup = { ...(name ? { name } : {}), ...(decl ? { decl } : {}), type, size, members, ...(fits ? { fits } : {}) };
      // A problem deeper in may already carry its own group of values: that one stays, this one goes beside it.
      const grouped: Issue = self ? { ...issue, union: group } : { ...issue, within: group };
      if (shared) grouped.note = shared;
      else delete grouped.note;
      // The value itself is the whole set of failing members; there is no single declaration to jump to.
      if (self) grouped.actual = members.map((m) => m.label).join(" | ");
      this.push(grouped);
    }
  }

  /** The only property of `target` whose type is exactly this one. */
  private belongsIn(source: ts.Type, target: ts.Type): string | undefined {
    if (target.isUnion() || !this.isObjectLike(target) || this.isFromDefaultLib(target)) return undefined;
    const homes = this.checker.getPropertiesOfType(target).filter((p) => this.checker.getNonNullableType(this.checker.getTypeOfSymbol(p)) === source);
    return homes.length === 1 ? homes[0]!.name : undefined;
  }

  /** A new finding, marked with the direction it was found in. `push` alone only re-files ones already marked. */
  private report(issue: Issue) {
    this.push(this.inputs % 2 ? { ...issue, input: true } : issue);
  }

  private push(issue: Issue) {
    if (this.issues.length >= MAX_ISSUES) {
      this.truncated = true;
      return;
    }
    const ps = locOf(this.top.s);
    const pt = locOf(this.top.t);
    if (ps || pt) issue = { ...issue, parent: { ...(ps ? { source: ps } : {}), ...(pt ? { target: pt } : {}) } };
    if (!("target" in issue) && !("source" in issue)) {
      const target = locOf(this.cur.t);
      const source = locOf(this.cur.s);
      if (target) issue = { ...issue, target };
      if (source) issue = { ...issue, source };
    }
    this.issues.push(issue);
  }

  private leaf(source: ts.Type, target: ts.Type, path: string, note?: string) {
    const lit = this.writtenLiteral(source);
    // The value written in the code is a literal the type does not mention (`role: "admin"` inside a plain object is typed `string`).
    // Fits the target: the object widened it, which TypeScript never says. Does not fit: show what was really written.
    const fits = lit && this.ok(lit, target);
    // Handed a bare `T`: its constraint is the only thing that says what that can be.
    const bound = this.inputs % 2 && source.flags & ts.TypeFlags.TypeParameter ? this.checker.getBaseConstraintOfType(source) : undefined;
    this.report({
      path,
      kind: "wrong-type",
      expected: this.expectedText(target),
      actual: lit && !fits ? this.short(lit) : this.short(source),
      full: this.fullTypes(source, target),
      note: note ?? (fits ? `${this.short(lit)} was widened to ${this.short(source)}; use \`as const\` or annotate the object` : bound ? `${this.short(source)} extends ${this.short(bound)}` : undefined),
    });
  }

  /** A named union of a few literals (`Role`) is not much help alone: spell out what it allows (`Role = "admin" | "user"`). */
  private expectedText(t: ts.Type): string {
    const name = this.short(t);
    if (!t.aliasSymbol || !t.isUnion() || t.types.length > 8) return name;
    if (!t.types.every((m) => m.isLiteral() || m.flags & (ts.TypeFlags.BooleanLiteral | ts.TypeFlags.Null | ts.TypeFlags.Undefined))) return name;
    const values = t.types.map((m) => this.short(m)).join(" | ");
    return values === name ? name : `${name} = ${values}`;
  }

  /** The literal type of the value written for the property being compared, when its type was widened to string / number / boolean. */
  private writtenLiteral(source: ts.Type): ts.Type | undefined {
    if (!(source.flags & (ts.TypeFlags.String | ts.TypeFlags.Number | ts.TypeFlags.Boolean))) return undefined;
    const sym = this.cur.s;
    const decl = sym?.valueDeclaration;
    if (!sym || !decl || !ts.isPropertyAssignment(decl) || this.checker.getTypeOfSymbol(sym) !== source) return undefined;
    const init = decl.initializer;
    const literal =
      ts.isStringLiteralLike(init) || ts.isNumericLiteral(init) || init.kind === ts.SyntaxKind.TrueKeyword || init.kind === ts.SyntaxKind.FalseKeyword ||
      (ts.isPrefixUnaryExpression(init) && init.operator === ts.SyntaxKind.MinusToken && ts.isNumericLiteral(init.operand));
    return literal ? this.checker.getTypeAtLocation(init) : undefined;
  }

  // ------------------------------------------------------------------ walk

  diff(source: ts.Type, target: ts.Type, path: string, depth: number, note?: string): void {
    if (this.truncated) return;
    if (++this.work > MAX_WORK) {
      this.depthLimited = true;
      return;
    }
    if (this.ok(source, target)) {
      this.matched++;
      return;
    }

    // Cycle guard: a pair already being compared is assumed fine (same as the checker does).
    let seen = this.inProgress.get(source);
    if (seen?.has(target)) return;
    if (!seen) this.inProgress.set(source, (seen = new Set()));
    seen.add(target);
    try {
      this.diffInner(source, target, path, depth, note);
    } finally {
      seen.delete(target);
    }
  }

  private diffInner(source: ts.Type, target: ts.Type, path: string, depth: number, note?: string) {
    const before = this.issues.length;

    // 1. `T | undefined` going into `T`: report the nullability, then keep checking the rest.
    if (source.isUnion()) {
      const nullish = source.types.filter(
        (m) => m.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null | ts.TypeFlags.Void) && !this.ok(m, target),
      );
      if (nullish.length) {
        this.report({
          path,
          kind: "maybe-undefined",
          expected: this.short(target),
          actual: this.short(source),
          full: this.fullTypes(source, target),
          note,
        });
        source = this.checker.getNonNullableType(source);
        if (this.ok(source, target)) return;
      }
    }

    if (depth >= MAX_DEPTH) {
      this.depthLimited = true;
      return this.leaf(source, target, path, note);
    }

    // 2. A union going in: every member has to fit; report the ones that do not.
    if (source.isUnion()) {
      this.diffUnionSource(source, target, path, depth, note);
      if (this.issues.length === before) this.leaf(source, target, path, note);
      return;
    }

    // 3. A union target: find the closest member and explain against it.
    if (target.isUnion()) {
      let candidates = target.types.filter((m) => this.isObjectLike(m));
      // A value that is not callable cannot be "close to" a function type.
      if (!source.getCallSignatures().length) {
        const plain = candidates.filter((m) => !m.getCallSignatures().length);
        if (plain.length) candidates = plain;
      }
      if (!this.isObjectLike(source) || candidates.length === 0) return this.leaf(source, target, path, note);
      let best: { member: ts.Type; sub: TypeDiffer; rank: number[] } | undefined;
      const sourceNames = new Set(this.checker.getPropertiesOfType(source).map((p) => p.name));
      const types = this.narrowedByTags(source, target);
      for (const member of candidates) {
        const sub = new TypeDiffer(this.checker, this.program);
        sub.inputs = this.inputs;
        sub.cur = this.cur;
        sub.top = this.top;
        sub.node = this.node;
        sub.variants = { source, types: types.includes(member) ? types : [member] };
        sub.diff(source, member, path, depth + 1);
        // Which member is the value *meant* to be? Prefer, in order: not the wrong kind of thing entirely, the one its own
        // tag names (`type: "custom"` means the custom variant, however little else fits; TypeScript agrees), the one that
        // shares the most property names with the value (even if mistyped), the one with the smallest fraction wrong.
        const names = this.checker.getPropertiesOfType(member).filter((p) => sourceNames.has(p.name)).length;
        const wrongKind = sub.issues.some((i) => i.path === path && i.kind === "wrong-type") ? 1 : 0;
        const wrong = sub.issues.reduce((n, i) => n + weight(i), 0); // grouping must not make a member look closer than it is
        // What the tags rule out comes before all of that: a variant can look like another kind of thing only because so much of it is missing.
        const rank = [types.includes(member) ? 0 : 1, wrongKind, this.wrongTags(source, member, candidates), -names / Math.max(1, sourceNames.size), wrong / Math.max(1, wrong + sub.matched), wrong];
        const better = !best || rank.some((v, i) => (v !== best!.rank[i] ? v < best!.rank[i]! : false) && rank.slice(0, i).every((u, j) => u === best!.rank[j]));
        if (better) best = { member, sub, rank };
      }
      if (!best || best.sub.issues.length === 0) return this.leaf(source, target, path, note);
      // Named by its own tag, or only the nearest guess: the reader has to be able to tell which.
      const tag = candidates.length > 1 && types.length === 1 && types[0] === best.member ? this.tagLabel(source, best.member, candidates) : undefined;
      const label = tag ? `matching variant: ${tag}` : candidates.length > 1 ? `closest match (1 of ${candidates.length}): ${this.memberLabel(best.member)}` : undefined;
      for (const issue of best.sub.issues) this.push({ ...issue, note: issue.note ?? label });
      this.matched += best.sub.matched;
      return;
    }

    // 4. Same generic on both sides (Control<A> vs Control<B>, Promise<A> vs Promise<B>, Foo<A, B> vs Foo<C, D>):
    //    name the type argument that differs instead of walking the generic's internals.
    const sourceElement = this.arrayElement(source);
    const targetElement = this.arrayElement(target);
    // Tuples: compare element by element. Walking the array's methods instead buries the real problem under dozens of rows.
    if (this.isTuple(target)) {
      if (!this.isTuple(source)) return this.leaf(source, target, path, note);
      const tElems = this.checker.getTypeArguments(target as ts.TypeReference);
      const sElems = this.checker.getTypeArguments(source as ts.TypeReference);
      const flags = ((target as ts.TypeReference).target as ts.TupleType).elementFlags;
      const hasRest = flags.some((f) => f & (ts.ElementFlags.Rest | ts.ElementFlags.Variadic));
      tElems.forEach((te, i) => {
        if (flags[i]! & (ts.ElementFlags.Rest | ts.ElementFlags.Variadic)) return;
        const se = sElems[i];
        if (!se) {
          if (!(flags[i]! & ts.ElementFlags.Optional)) this.report({ path: `${path}[${i}]`, kind: "missing", expected: this.short(te) });
          return;
        }
        this.diff(se, te, `${path}[${i}]`, depth + 1);
      });
      if (!hasRest && sElems.length > tElems.length) {
        this.report({ path: `${path}[${tElems.length}]`, kind: "unknown-prop", expected: this.short(target), note: `extra element, expected ${tElems.length}` });
      }
      if (this.issues.length === before) this.leaf(source, target, path, note);
      return;
    }
    if (this.isTuple(source) && targetElement) {
      this.checker.getTypeArguments(source as ts.TypeReference).forEach((se, i) => this.diff(se, targetElement, `${path}[${i}]`, depth + 1));
      if (this.issues.length === before) this.leaf(source, target, path, note);
      return;
    }
    if (sourceElement && targetElement) {
      if (this.diffArrayLiteral(path, targetElement, depth)) return;
      this.diff(sourceElement, targetElement, `${path}[]`, depth + 1);
      if (this.issues.length === before) this.leaf(source, target, path, note);
      return;
    }
    const args = this.genericArguments(source, target) ?? this.baseArguments(source, target);
    if (args) {
      args.pairs.forEach(([s, t], i) => {
        const label = args.names[i];
        this.diff(s, t, label === "" ? path : label?.startsWith("[") ? `${path}${label}` : `${path}<${label ?? i}>`, depth + 1);
      });
      if (this.issues.length > before) return;
      if (args.isReference) return this.leaf(source, target, path, note);
      // an alias whose arguments all fit but whose shapes do not: fall through to the structural walk
    }

    // 5. Object shapes: compare property by property.
    if (this.isObjectLike(source) && this.isObjectLike(target) && !this.isFromDefaultLib(target)) {
      this.diffObjects(source, target, path, depth);
      if (this.issues.length === before && !this.reportUnknownProps(source, target, path)) this.leaf(source, target, path, note);
      return;
    }

    return this.leaf(source, target, path, note);
  }

  /** `type "user/login"`: the literal of the value that this member takes and another one does not. */
  private tagLabel(source: ts.Type, member: ts.Type, candidates: ts.Type[]): string | undefined {
    const takes = (t: ts.Type, name: string, value: ts.Type) => {
      const p = this.checker.getPropertyOfType(t, name);
      return p && this.ok(value, this.checker.getTypeOfSymbol(p));
    };
    for (const p of this.checker.getPropertiesOfType(source)) {
      const value = this.checker.getTypeOfSymbol(p);
      if (value.flags & ts.TypeFlags.Unit && takes(member, p.name, value) && candidates.some((c) => takes(c, p.name, value) === false)) return `${p.name} ${this.checker.typeToString(value)}`;
    }
    return undefined;
  }

  /** How many of the value's literal properties rule this member out while fitting another one. */
  private wrongTags(source: ts.Type, member: ts.Type, candidates: ts.Type[]): number {
    const typeIn = (t: ts.Type, name: string) => {
      const p = this.checker.getPropertyOfType(t, name);
      return p && this.checker.getTypeOfSymbol(p);
    };
    return this.checker.getPropertiesOfType(source).filter((p) => {
      const value = this.checker.getTypeOfSymbol(p);
      if (!(value.flags & ts.TypeFlags.Unit) || value.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)) return false;
      const here = typeIn(member, p.name);
      return !!here && !this.ok(value, here) && candidates.some((c) => c !== member && !!typeIn(c, p.name) && this.ok(value, typeIn(c, p.name)!));
    }).length;
  }

  /**
   * Nothing was missing or mistyped, yet the object is rejected: that is TypeScript's excess-property /
   * weak-type check. Name the properties the target does not know, with a "did you mean" when one is close.
   */
  private reportUnknownProps(source: ts.Type, target: ts.Type, path: string, skip: Set<string> = new Set()): boolean {
    const known = this.checker.getPropertiesOfType(target).map((p) => p.name);
    let found = false;
    const sourceNames = new Set(this.checker.getPropertiesOfType(source).map((p) => p.name));
    // A typo usually sits next to the property it should have been: prefer names the source lacks
    const absent = known.filter((k) => !sourceNames.has(k));
    for (const sp of this.checker.getPropertiesOfType(source)) {
      if (known.includes(sp.name) || skip.has(sp.name) || this.isIndexed(target, sp.name)) continue;
      const lower = sp.name.toLowerCase();
      const pool = absent.length ? absent : known;
      const contained = pool.find((k) => k.length >= 3 && lower.length >= 3 && (lower.includes(k.toLowerCase()) || k.toLowerCase().includes(lower)));
      const near = pool.filter((k) => similarNames(sp.name, k)).map((k) => ({ k, d: editDistance(k.toLowerCase(), lower) })).sort((a, b) => a.d - b.d)[0];
      const hint = contained ?? near?.k;
      this.report({
        path: join(path, sp.name),
        kind: "unknown-prop",
        expected: this.short(target),
        note: !hint ? undefined : this.fits(sp, target, hint) ? `did you mean "${hint}"?` : `similar name: "${hint}", but its type differs`,
        source: locOf(sp),
      });
      found = true;
    }
    return found;
  }

  /**
   * TypeScript's excess-property check, which it runs on object literals only and after everything else fits. Like it:
   * only properties written in the literal itself count (one that arrives through a spread is accepted, whatever its name),
   * and against a union a property is known when any member the value could still be has it, as long as its value fits there.
   */
  private reportExcessProps(source: ts.Type, target: ts.Type, path: string, renamed: Set<string>) {
    if (!((source as ts.ObjectType).objectFlags & ts.ObjectFlags.FreshLiteral)) return;
    const literal = source.symbol?.valueDeclaration;
    const written = (p: ts.Symbol) => !!literal && p.valueDeclaration?.parent === literal;
    const others = this.variants?.source === source ? this.variants.types.filter((t) => t !== target) : [];
    const accepted = new Set(renamed);
    for (const p of this.checker.getPropertiesOfType(source)) {
      if (!written(p)) accepted.add(p.name);
      if (accepted.has(p.name) || this.isIndexed(target, p.name) || this.checker.getPropertyOfType(target, p.name)) continue;
      const known = others.flatMap((t) => {
        const sym = this.checker.getPropertyOfType(t, p.name);
        return sym ? [{ sym, type: this.checker.getTypeOfSymbol(sym) }] : [];
      });
      if (!known.length && !others.some((t) => this.isIndexed(t, p.name))) continue;
      accepted.add(p.name);
      const value = this.checker.getTypeOfSymbol(p);
      if (!known.length || known.some((k) => this.ok(value, k.type))) continue;
      // Not unknown to the union, but wrong for every member that has it.
      this.report({
        path: join(path, p.name),
        kind: "wrong-type",
        expected: [...new Set(known.map((k) => this.short(k.type)))].join(" | "),
        actual: this.short(value),
        source: locOf(p),
        target: locOf(known[0]!.sym),
      });
    }
    this.reportUnknownProps(source, target, path, accepted);
  }

  /** Whether an index signature of the type covers this name. */
  private isIndexed(t: ts.Type, name: string): boolean {
    return this.checker.getIndexInfosOfType(t).some(
      ({ keyType }) =>
        !!(keyType.flags & ts.TypeFlags.String) || (keyType.flags & ts.TypeFlags.Number ? String(+name) === name : this.ok(this.checker.getStringLiteralType(name), keyType)),
    );
  }

  /** The members of a union the value could still be, going by its literal properties: `type: "a"` rules out the variants with another `type`. */
  private narrowedByTags(source: ts.Type, union: ts.UnionType): ts.Type[] {
    const members = union.types.filter((m) => this.isObjectLike(m));
    let left = members;
    for (const p of this.checker.getPropertiesOfType(source)) {
      const typeIn = (t: ts.Type) => {
        const sym = this.checker.getPropertyOfType(t, p.name);
        return sym && this.checker.getTypeOfSymbol(sym);
      };
      const wanted = members.map(typeIn).filter((t) => t !== undefined);
      const tag = wanted.some((t) => (t.isUnion() ? t.types : [t]).every((m) => m.flags & ts.TypeFlags.Unit)) && wanted.some((t) => t !== wanted[0]);
      if (!tag) continue;
      const value = this.checker.getTypeOfSymbol(p);
      const fits = (t: ts.Type) => (value.isUnion() ? value.types : [value]).some((v) => this.ok(v, t));
      if (!left.some((m) => typeIn(m) && fits(typeIn(m)!))) continue; // it matches none of them, so it rules nothing out
      left = left.filter((m) => !typeIn(m) || fits(typeIn(m)!));
    }
    return left;
  }

  private fits(sourceProp: ts.Symbol, target: ts.Type, targetName: string): boolean {
    const wanted = this.checker.getPropertyOfType(target, targetName);
    return !!wanted && this.ok(this.checker.getTypeOfSymbol(sourceProp), this.checker.getTypeOfSymbol(wanted));
  }

  /** A declared interface or class (as opposed to an object literal type, an alias of a mapped type, or a union). */
  private isNamedStructure(t: ts.Type): boolean {
    if (t.isUnion() || t.isIntersection()) return false;
    const sym = t.getSymbol();
    return !!sym?.declarations?.some((d) => ts.isInterfaceDeclaration(d) || ts.isClassDeclaration(d) || ts.isClassExpression(d));
  }

  private diffObjects(source: ts.Type, target: ts.Type, path: string, depth: number) {
    const checker = this.checker;

    // Functions: compare return type and parameters (parameters are contravariant).
    const tSigs = target.getCallSignatures();
    if (tSigs.length) {
      const sSigs = source.getCallSignatures();
      if (!sSigs.length) return this.leaf(source, target, path);
      const ts0 = tSigs[0]!;
      const ss0 = sSigs[0]!;
      this.diff(ss0.getReturnType(), ts0.getReturnType(), `${path}()`, depth + 1);
      ts0.getParameters().forEach((tp, i) => {
        const sp = ss0.getParameters()[i];
        if (!sp) return;
        // The pair is compared the other way round, so where each side is declared has to turn round with it.
        const outer = this.cur;
        this.cur = { s: tp, t: sp };
        this.inputs++;
        this.diff(checker.getTypeOfSymbol(tp), checker.getTypeOfSymbol(sp), `${path}(${tp.name})`, depth + 1);
        this.inputs--;
        this.cur = outer;
      });
      return;
    }

    // Two different named interfaces/classes (HTMLButtonElement vs HTMLAnchorElement): twenty "missing" lines hide the one
    // real fact, which is that the wrong kind of thing arrived. Say that, and keep a sample of what is missing.
    const named = this.isNamedStructure(source) && this.isNamedStructure(target);
    if (named) {
      const missingNames = checker
        .getPropertiesOfType(target)
        .filter((tp) => !(tp.flags & ts.SymbolFlags.Optional) && !tp.name.startsWith("_") && !tp.name.includes("#") && !checker.getPropertyOfType(source, tp.name))
        .map((tp) => tp.name);
      if (missingNames.length > NAMED_COLLAPSE_AT) {
        this.report({
          path,
          kind: "wrong-type",
          expected: this.short(target),
          actual: this.short(source),
          note: `${this.short(source) === this.short(target) ? "two different declarations with the same name; " : ""}${missingNames.length} properties missing: ${missingNames.slice(0, 4).join(", ")}, …`,
        });
        return;
      }
    }

    // Properties the source has that the target does not know: candidates for "you misspelled this one".
    const targetNames = new Set(checker.getPropertiesOfType(target).map((p) => p.name));
    const extras = checker.getPropertiesOfType(source).filter((p) => !targetNames.has(p.name));
    const renamed = new Set<string>();

    // Named properties of the target.
    for (const tp of checker.getPropertiesOfType(target)) {
      const name = tp.name;
      const sp = checker.getPropertyOfType(source, name);
      const symLabel = symbolLabel(tp);
      const propPath = symLabel ? `${path}${symLabel}` : join(path, name);
      const optional = (tp.flags & ts.SymbolFlags.Optional) !== 0;
      // Internal methods (zod's _parse, _parseSync...) restate the same data through another door; skip them.
      if (name.includes("#")) { // ES #private members never take part in structural checks by name
        this.matched++;
        continue;
      }
      if (name.startsWith("_") && checker.getTypeOfSymbol(tp).getCallSignatures().length) {
        this.matched++;
        continue;
      }
      if (!sp) {
        if (optional) {
          this.matched++;
          continue;
        }
        const similar = named || this.isNamedStructure(source) ? [] : extras.filter((x) => !renamed.has(x.name) && similarNames(x.name, name));
        // Only call it a rename when the value would actually fit under the new name. Otherwise the two merely look alike.
        const typo = similar.find((x) => this.ok(checker.getTypeOfSymbol(x), checker.getTypeOfSymbol(tp)));
        if (typo) {
          renamed.add(typo.name);
          this.report({ path: join(path, typo.name), kind: "rename", expected: name, actual: this.short(checker.getTypeOfSymbol(tp)), source: locOf(typo), target: locOf(tp) });
          continue;
        }
        // Read from the value the reader's code supplies; inside a callback parameter the roles are the other way round.
        const elsewhere = this.inputs ? undefined : soleLocation(this.program, source, target, tp);
        const alternatives = elsewhere && [{ ...elsewhere, path: path ? `${path}.${elsewhere.path}` : elsewhere.path }];
        this.report({ path: propPath, kind: "missing", expected: this.short(checker.getTypeOfSymbol(tp)), target: locOf(tp), ...(alternatives ? { alternatives } : {}), ...(similar.length ? { lookalikes: similar.map((x) => x.name) } : {}) });
        continue;
      }
      const expected = checker.getTypeOfSymbol(tp);
      const actual = checker.getTypeOfSymbol(sp);
      const outer = this.cur;
      const outerTop = this.top;
      const outerNode = this.node;
      this.cur = { s: sp, t: tp };
      this.node = this.writtenFor(sp);
      if (!outer.s && !outer.t) this.top = this.cur;
      this.diff(actual, expected, propPath, depth + 1);
      this.cur = outer;
      this.top = outerTop;
      this.node = outerNode;
    }

    this.reportExcessProps(source, target, path, renamed);

    // Index signatures (Record<string, X>, { [k: string]: X }): every source property must fit.
    for (const info of checker.getIndexInfosOfType(target)) {
      for (const sp of checker.getPropertiesOfType(source)) {
        const outer = this.cur;
        const outerNode = this.node;
        this.cur = { s: sp };
        this.node = this.writtenFor(sp);
        this.diff(checker.getTypeOfSymbol(sp), info.type, join(path, sp.name), depth + 1);
        this.cur = outer;
        this.node = outerNode;
      }
    }
  }
}

/** How many separate problems a row stands for. */
export const weight = (i: Issue) => (i.union?.members.length ?? 1) * (i.within?.members.length ?? 1);

const memberLabels = (i: Issue) => [...(i.union?.members ?? []), "/", ...(i.within?.members ?? [])].map((m) => (typeof m === "string" ? m : m.label));

/**
 * Libraries like zod carry the same data under phantom fields (_type, _output, _input). Show each problem once,
 * as if the schema were the plain type, instead of three or four times.
 */
const PHANTOM = /^(_type|_output|_input)(?=[.[(]|$)\.?/;
function collapsePhantoms(issues: Issue[]): Issue[] {
  if (!issues.some((i) => PHANTOM.test(i.path) || i.path.includes("<"))) return issues;
  const seen = new Set<string>();
  const out: Issue[] = [];
  for (const i of issues) {
    const path = i.path.replace(PHANTOM, "");
    const key = `${path.replace(/<[^>]*>/g, "")}|${i.kind}|${i.expected}|${i.actual}|${memberLabels(i).join()}`; // Output vs Input of the same schema say the same thing
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...i, path });
  }
  return out;
}

/** `password` unknown + `pass` missing on the same object is one mistake: a rename. */
function mergeRenames(issues: Issue[]): Issue[] {
  const parentOf = (path: string) => path.replace(/(\.[^.[\]]+|\["[^"]*"\])$/, "");
  const hint = (i: Issue) => /did you mean "([^"]+)"/.exec(i.note ?? "")?.[1];
  const drop = new Set<Issue>();
  const out: Issue[] = [];
  for (const i of issues) {
    if (i.kind !== "unknown-prop" || !hint(i)) continue;
    const want = hint(i)!;
    const parent = parentOf(i.path);
    const missing = issues.find((m) => m.kind === "missing" && !drop.has(m) && m.path === (parent ? `${parent}.${want}` : want));
    if (missing) {
      drop.add(i);
      drop.add(missing);
    }
  }
  for (const i of issues) {
    if (!drop.has(i)) {
      out.push(i);
      continue;
    }
    if (i.kind !== "unknown-prop") continue;
    const want = hint(i)!;
    const parent = parentOf(i.path);
    const missing = issues.find((m) => m.kind === "missing" && m.path === (parent ? `${parent}.${want}` : want))!;
    out.push({ path: i.path, kind: "rename", expected: want, actual: missing.expected, source: i.source, target: missing.target });
  }
  return out;
}

/** A look-alike already named on the "missing" row is not repeated on its own row. */
function dropEchoedNotes(issues: Issue[]): Issue[] {
  return issues.map((i) => {
    const wanted = i.kind === "unknown-prop" ? /^similar name: "([^"]+)"/.exec(i.note ?? "")?.[1] : undefined;
    const name = i.path.slice(i.path.lastIndexOf(".") + 1);
    const parent = i.path.slice(0, i.path.lastIndexOf(".") + 1);
    if (!wanted || !issues.some((m) => m.kind === "missing" && m.path === parent + wanted && m.lookalikes?.includes(name))) return i;
    const { note: _echo, ...rest } = i;
    return rest;
  });
}

function finish(issues: Issue[]): Issue[] {
  return dropEchoedNotes(mergeRenames(collapsePhantoms(issues)));
}

/** Names that are plausibly the same property typed differently: one contains the other, or a small edit distance. */
export function similarNames(a: string, b: string): boolean {
  const x = a.toLowerCase(), y = b.toLowerCase();
  if (x === y) return true;
  if (x.length >= 3 && y.length >= 3 && (x.includes(y) || y.includes(x))) return true;
  // Short names are one edit from everything (`a` / `b`, `id` / `ip`): only longer names can be "close".
  const limit = Math.min(2, Math.floor(Math.max(x.length, y.length) / 3));
  return limit >= 1 && editDistance(x, y) <= limit;
}

function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
    {
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) dp[i]![j] = Math.min(dp[i]![j]!, dp[i - 2]![j - 2]! + 1); // swapped neighbours count as one edit
    }
  return dp[a.length]![b.length]!;
}
