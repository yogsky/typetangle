import ts from "typescript";
import { join } from "./path.ts";

/** One test on one property: `status === "ok" || status === "cached"`, or with `not`, `status !== "legacy"`. */
export interface Clause {
  /** Path of the value whose property is tested. */
  at: string;
  prop: string;
  values: string[];
  not?: boolean;
}
/** A condition the checker confirms: every clause holds for the variants it is about, and for no other. */
export type When = Clause[];

const MAX_VALUES = 3;
const LITERAL = ts.TypeFlags.StringLiteral | ts.TypeFlags.NumberLiteral | ts.TypeFlags.BooleanLiteral;

/**
 * A test that holds for every type in `has` and for none in `lacks`. It needs a property that all of them always carry with
 * literal values, and the values must not overlap; otherwise the statement would be false for some value.
 */
export function tellsApart(checker: ts.TypeChecker, has: readonly ts.Type[], lacks: readonly ts.Type[], at = ""): When | undefined {
  /** By value at run time, so an enum member and the number it stands for count as the same. */
  const values = (t: ts.Type, name: string): Map<string, string> | undefined => {
    const sym = checker.getPropertyOfType(t, name);
    if (!sym || sym.flags & ts.SymbolFlags.Optional) return undefined;
    const type = checker.getTypeOfSymbol(sym);
    const each = type.isUnion() ? type.types : [type];
    if (!each.every((m) => m.flags & LITERAL)) return undefined;
    return new Map(each.map((m) => [m.isStringLiteral() || m.isNumberLiteral() ? JSON.stringify(m.value) : checker.typeToString(m), checker.typeToString(m)]));
  };
  if (!has.length || !lacks.length) return undefined;
  for (const { name } of checker.getPropertiesOfType(has[0]!)) {
    const [mine, theirs] = [has, lacks].map((list) => {
      const all = list.map((t) => values(t, name));
      return all.every((v) => v !== undefined) ? new Map(all.flatMap((v) => [...v!])) : undefined;
    });
    if (!mine || !theirs || [...mine.keys()].some((k) => theirs.has(k))) continue;
    // Whichever way says it in fewer tests.
    if (theirs.size === 1 && mine.size > 2) return [{ at, prop: name, values: [...theirs.values()], not: true }];
    if (mine.size <= MAX_VALUES) return [{ at, prop: name, values: [...mine.values()] }];
  }
  return undefined;
}

/** `status === "ok" || status === "cached"`. `path` is the property it is said about: a test further up is given its own path. */
export function whenText(when: When, path?: string): string {
  const each = when.map((c) => {
    const beside = path === undefined || c.at.includes("(") || (path.startsWith(c.at) && !/[.[(<]/.test(path.slice(c.at.length).replace(/^\./, "")));
    const name = join(beside ? "" : c.at, c.prop);
    return { text: c.values.map((v) => `${name} ${c.not ? "!==" : "==="} ${v}`).join(c.not ? " && " : " || "), wide: !c.not && c.values.length > 1 };
  });
  return each.map((x) => (x.wide && each.length > 1 ? `(${x.text})` : x.text)).join(" && ");
}
