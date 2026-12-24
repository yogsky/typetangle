import ts from "typescript";

/**
 * What TypeScript's own message states and whether it takes work to read, from the structure of the diagnostic: each link
 * of its chain has a code that says what kind of statement it is. Only the names inside a statement of a known kind are
 * taken from its text. Anything not recognised counts as hard to read, so the comparison is shown when in doubt.
 */
export interface Told {
  /** The properties its explanation goes through, outermost first. It follows a single one, even when several are wrong. */
  names: string[];
  /** Properties it lists as missing. */
  missing: string[];
  /** The property it says the target does not know. */
  excess?: string;
  /** It already asks "Did you mean ...?". */
  suggests: boolean;
  /**
   * It explains itself through the parts of a type (properties, parameters, overloads) or writes out whole object shapes,
   * rather than saying in a sentence that this value is not that type. Has nothing to do with how long it is.
   */
  structural: boolean;
  /** The type it gives for the value, as written in its first sentence. */
  source?: string;
}

const PROPERTY = 2326; // Types of property 'a' are incompatible.
const PATH = new Set([2200, 2201]); // The types of 'a.b' / returned by 'a.b()' are incompatible between these types.
const POSITION = 2626; // Type at position 0 in source is not compatible with type at position 0 in target.
const NOT_ASSIGNABLE = new Set([2322, 2345]);
/** One type is not the other, said about the value itself and at most repeated for one member of its union. */
const PLAIN = new Set([...NOT_ASSIGNABLE, 2559, 2820]);
const MISSING_ONE = 2741;
const MISSING_SEVERAL = new Set([2739, 2740]);
const UNKNOWN_PROPERTY = new Set([2353, 2561]);
const SUGGESTS = new Set([2551, 2552, 2561, 2820]);

export function toldBy(message: string | ts.DiagnosticMessageChain, code: number): Told {
  const told: Told = { names: [], missing: [], suggests: false, structural: false };
  const quoted = (text: string) => /'(.*?)'/.exec(text)?.[1];
  const read = (text: string, c: number, level: number) => {
    if (SUGGESTS.has(c)) told.suggests = true;
    if (c === PROPERTY) told.names.push(...[quoted(text)].filter((n) => n !== undefined));
    else if (PATH.has(c)) told.names.push(...(quoted(text) ?? "").replace(/\(\.*\)/g, "").replace(/^new /, "").split(".").filter(Boolean));
    else if (c === POSITION) told.names.push(`[${/position (\d+)/.exec(text)?.[1]}]`);
    else if (c === MISSING_ONE) told.missing.push(...[quoted(text)].filter((n) => n !== undefined));
    else if (MISSING_SEVERAL.has(c)) told.missing.push(...text.slice(text.lastIndexOf("': ") + 3).replace(/,? and \d+ more\.?$/, "").split(", "));
    else if (UNKNOWN_PROPERTY.has(c)) told.excess = /(?:and|but) '(.*?)' does not exist/.exec(text)?.[1];
    const missing = c === MISSING_ONE || MISSING_SEVERAL.has(c);
    // The template of these has no brace of its own: one means a type was printed as its whole shape.
    if (missing ? level > 1 || text.includes("{") : !PLAIN.has(c) && !(level === 1 && UNKNOWN_PROPERTY.has(c))) told.structural = true;
    if (level === 1 && NOT_ASSIGNABLE.has(c)) told.source = /^(?:Argument of type|Type) '(.*?)' is not assignable to/s.exec(text)?.[1];
  };
  const walk = (m: ts.DiagnosticMessageChain, level: number) => {
    read(m.messageText, m.code, level);
    for (const n of m.next ?? []) walk(n, level + 1);
  };
  if (typeof message === "string") read(message, code, 1);
  else walk(message, 1);
  return told;
}
