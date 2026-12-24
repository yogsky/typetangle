import type { DiagnosticRange, Explained } from "./explain.ts";
import { functionOf, readable, splitLabel, steps } from "./path.ts";
import { contextKey, join, type Alternative, type Issue, type Loc, type TypeMember, type UnionGroup } from "./diff.ts";
import type { TypeNames } from "./names.ts";
import { whenText } from "./when.ts";

/** Codicon path data (16x16), inlined so the panel needs no font file. */
const ICON_PATH = {
  error: "M8 1C4.14 1 1 4.14 1 8C1 11.86 4.14 15 8 15C11.86 15 15 11.86 15 8C15 4.14 11.86 1 8 1ZM8 14C4.691 14 2 11.309 2 8C2 4.691 4.691 2 8 2C11.309 2 14 4.691 14 8C14 11.309 11.309 14 8 14ZM10.854 5.854L8.708 8L10.854 10.146C11.049 10.341 11.049 10.658 10.854 10.853C10.756 10.951 10.628 10.999 10.5 10.999C10.372 10.999 10.244 10.95 10.146 10.853L8 8.707L5.854 10.853C5.756 10.951 5.628 10.999 5.5 10.999C5.372 10.999 5.244 10.95 5.146 10.853C4.951 10.658 4.951 10.341 5.146 10.146L7.292 8L5.146 5.854C4.951 5.659 4.951 5.342 5.146 5.147C5.341 4.952 5.658 4.952 5.853 5.147L7.999 7.293L10.145 5.147C10.34 4.952 10.657 4.952 10.852 5.147C11.047 5.342 11.047 5.659 10.852 5.854H10.854Z",
  add: "M8 1.5C8 1.22386 7.77614 1 7.5 1C7.22386 1 7 1.22386 7 1.5V7H1.5C1.22386 7 1 7.22386 1 7.5C1 7.77614 1.22386 8 1.5 8H7V13.5C7 13.7761 7.22386 14 7.5 14C7.77614 14 8 13.7761 8 13.5V8H13.5C13.7761 8 14 7.77614 14 7.5C14 7.22386 13.7761 7 13.5 7H8V1.5Z",
  warning: "M14.831 11.965L9.206 1.714C8.965 1.274 8.503 1 8 1C7.497 1 7.035 1.274 6.794 1.714L1.169 11.965C1.059 12.167 1 12.395 1 12.625C1 13.383 1.617 14 2.375 14H13.625C14.383 14 15 13.383 15 12.625C15 12.395 14.941 12.167 14.831 11.965ZM13.625 13H2.375C2.168 13 2 12.832 2 12.625C2 12.561 2.016 12.5 2.046 12.445L7.671 2.195C7.736 2.075 7.863 2 8 2C8.137 2 8.264 2.075 8.329 2.195L13.954 12.445C13.984 12.501 14 12.561 14 12.625C14 12.832 13.832 13 13.625 13ZM8.75 11.25C8.75 11.664 8.414 12 8 12C7.586 12 7.25 11.664 7.25 11.25C7.25 10.836 7.586 10.5 8 10.5C8.414 10.5 8.75 10.836 8.75 11.25ZM7.5 9V5.5C7.5 5.224 7.724 5 8 5C8.276 5 8.5 5.224 8.5 5.5V9C8.5 9.276 8.276 9.5 8 9.5C7.724 9.5 7.5 9.276 7.5 9Z",
  swap: "M11.3536 1.64645C11.1583 1.45118 10.8417 1.45118 10.6464 1.64645C10.4512 1.84171 10.4512 2.15829 10.6464 2.35355L12.2929 4H2.5C2.22386 4 2 4.22386 2 4.5C2 4.77614 2.22386 5 2.5 5H12.2929L10.6464 6.64645C10.4512 6.84171 10.4512 7.15829 10.6464 7.35355C10.8417 7.54882 11.1583 7.54882 11.3536 7.35355L13.8536 4.85355C14.0488 4.65829 14.0488 4.34171 13.8536 4.14645L11.3536 1.64645ZM5.35355 9.35355C5.54882 9.15829 5.54882 8.84171 5.35355 8.64645C5.15829 8.45118 4.84171 8.45118 4.64645 8.64645L2.14645 11.1464C1.95118 11.3417 1.95118 11.6583 2.14645 11.8536L4.64645 14.3536C4.84171 14.5488 5.15829 14.5488 5.35355 14.3536C5.54882 14.1583 5.54882 13.8417 5.35355 13.6464L3.70711 12H13.5C13.7761 12 14 11.7761 14 11.5C14 11.2239 13.7761 11 13.5 11H3.70711L5.35355 9.35355Z",
  extra: "M8 1C4.14 1 1 4.14 1 8s3.14 7 7 7 7-3.14 7-7-3.14-7-7-7Zm0 13c-3.31 0-6-2.69-6-6s2.69-6 6-6 6 2.69 6 6-2.69 6-6 6ZM4.5 7.5h7v1h-7Z",
  slash: "M8 1C4.14 1 1 4.14 1 8s3.14 7 7 7 7-3.14 7-7-3.14-7-7-7ZM2 8c0-3.31 2.69-6 6-6 1.48 0 2.84.54 3.89 1.43l-8.46 8.46A5.97 5.97 0 0 1 2 8Zm6 6a5.97 5.97 0 0 1-3.89-1.43l8.46-8.46A5.97 5.97 0 0 1 14 8c0 3.31-2.69 6-6 6Z",
} as const;
const KIND_ICON_NAME: Record<Issue["kind"], keyof typeof ICON_PATH> = {
  missing: "add",
  "wrong-type": "error",
  "maybe-undefined": "warning",
  "unknown-prop": "extra",
  rename: "swap",
  "no-property": "slash",
};
export const iconSvg = (kind: Issue["kind"]) =>
  `<svg class="ic" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="currentColor" d="${ICON_PATH[KIND_ICON_NAME[kind]]}"/></svg>`;
/** `string | null` says "null", `string | undefined` says "undefined" (never one for the other). */
export function nullishWord(i: Issue): string {
  // From the members the checker rejects. The printed type is only for a value that is not a union: it can be cut short, or hold the text "null".
  const a = i.members?.filter((m) => m.fails).map((m) => m.text).filter((t) => /^(?:null|undefined|void)$/.test(t)).join(" ") || (i.actual ?? "");
  const hasNull = /\bnull\b/.test(a);
  const hasUndef = /\bundefined\b|\bvoid\b/.test(a);
  return hasNull && hasUndef ? "null or undefined" : hasNull ? "null" : "undefined";
}
export const kindText = (i: Issue) => {
  if (i.input) {
    if (i.kind === "missing") return "Not passed in";
    if (i.kind === "maybe-undefined") return `Doesn't accept ${nullishWord(i)}`;
    if (i.kind === "rename") return "Different name";
  }
  return i.kind === "maybe-undefined" ? `May be ${nullishWord(i).replace(" or undefined", "/undefined")}` : KIND_TEXT[i.kind];
};

export const KIND_TEXT: Record<Issue["kind"], string> = {
  missing: "Missing",
  "wrong-type": "Wrong type",
  "maybe-undefined": "May be undefined",
  "unknown-prop": "Not expected",
  rename: "Similar name",
  "no-property": "Doesn't exist",
};
/** TypeScript's own message is a wall: a chain of "Types of property ... are incompatible" lines, or just very long. */
const isWall = (native: string) => native.split("\n").length >= 3 || native.length > 240;

/**
 * Whether an error is worth a card in the panel, and with it the status bar and Quick Fix. The hover decides for itself what
 * it has to add (`hoverMarkdown`); staying quiet there never takes an error off this list. One plain difference is just TypeScript's
 * sentence again, so stay quiet unless there are several, TypeScript itself gave up ("... and 12 more"),
 * or it buried even one difference under a wall of text (then the exact path is the whole point).
 */
export function worthShowing(e: Explained, minDifferences = 2): boolean {
  const { issues, truncated } = e.result;
  const cut = /\band \d+ more\b|\.\.\. \d+ more \.\.\./.test(e.native) || isWall(e.native);
  // A missing property earns a card when there is something TypeScript's sentence does not say: where else it lives, or which union members have it.
  if (e.object) return issues.length >= minDifferences || cut || issues.some((i) => i.onMembers || i.alternatives?.some((a) => a.basis !== "typescript"));
  if (issues.some(locationOf)) return true;
  // A grouped row stands for every member in it.
  return issues.reduce((n, i) => n + (i.union?.members.length ?? i.within?.members.length ?? 1), 0) >= minDifferences || !!truncated || cut;
}

const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** Where a missing property is instead: a place the checker confirmed, never a guess. */
export const locationOf = (i: Issue): Alternative | undefined => (i.kind === "missing" ? i.alternatives?.[0] : undefined);

/** A row, which may carry a second finding about the same property: `also` says it where the type itself cannot. */
export type Row = Issue & { also?: string; /** The value's whole type, when `union` is only the part of it that is not null or undefined. */ whole?: string };

/**
 * A value of the wrong type that may also be undefined is one row with both, not two rows that look alike.
 * Only when both are about the same property and the same expected type; counted array elements stay apart.
 */
export function combined(issues: Issue[]): Row[] {
  const absorbed = new Set<Issue>();
  const merged = new Map<Issue, Row>();
  for (const w of issues) {
    if (w.kind !== "wrong-type" || w.input || w.within || w.elements) continue;
    const m = issues.find(
      (m) =>
        m.kind === "maybe-undefined" && !m.input && !absorbed.has(m) && m.path === w.path && m.expected === w.expected && !m.union && !m.within &&
        (sameLoc(m.target, w.target) || (!m.target && !w.target)) && !m.elements &&
        (!!w.union || (!!w.actual && !!m.actual?.includes(w.actual))),
    );
    if (!m) continue;
    absorbed.add(m);
    // The undefined is one more member that does not fit. Without a union the full type already shows it.
    const same = (text: string) => w.members?.find((x) => x.text === text);
    const members = m.members?.map(({ text, fails, wrong }) => ({ text, fails: fails || (same(text)?.fails ?? !!wrong) }));
    const names = m.names?.actual ? { names: { ...w.names, actual: m.names.actual } } : {};
    merged.set(w, w.union ? { ...w, ...names, also: `may also be ${nullishWord(m)}`, ...(members ? { members, whole: members.map((x) => x.text).join(" | ") } : {}) } : { ...w, ...names, actual: m.actual!, ...(members ? { members } : {}) });
  }
  return issues.filter((i) => !absorbed.has(i)).map((i) => merged.get(i) ?? i);
}

/** One side of a row: plain words, or a type set as code, which may lead to where it is declared. */
export type Part = string | { code: string; at?: Loc; names?: TypeNames; members?: TypeMember[]; /** The value's own type, which `union` and `members` describe. */ own?: true };

/**
 * What the reader's code has and what is required of it, for every surface (hover, panel, report).
 * For a value handed to their code the engine's pair is the other way round, and "has" is what the code accepts.
 */
export function sides(i: Row): { actual: Part[]; expected: Part[] } {
  // The required type links to its declaration when that is somewhere other than the reader's own.
  const at = sameLoc(i.source, i.target) ? undefined : i.input ? i.source : i.target;
  const { actual, expected } = i.names ?? {};
  const required = (code: string): Part => ({ code, ...(at ? { at } : {}), ...(expected ? { names: expected } : {}) });
  const accepted = (code: string): Part => ({ code, ...(expected ? { names: expected } : {}) });
  const value = (code: string): Part => ({ code, own: true, ...(i.input && at ? { at } : {}), ...(actual ? { names: actual } : {}), ...(i.members ? { members: i.members } : {}) });
  const union = i.whole ?? (i.union ? (i.union.name ?? i.union.type ?? i.union.members.map((m) => m.label).join(" | ")) : undefined);
  if (i.input) {
    const nullish = (i.members ?? []).filter((m) => m.fails).map((m) => m.text).join(" | ") || nullishWord(i).replace(" or ", " | ");
    if (i.kind === "missing") return { actual: ["requires ", accepted(i.expected)], expected: ["not passed in"] };
    if (i.kind === "maybe-undefined") return { actual: ["accepts only ", accepted(i.expected)], expected: ["must also accept ", { code: nullish, ...(at ? { at } : {}) }] };
    if (i.kind === "rename") return { actual: ["reads ", { code: i.expected }], expected: ["is passed ", { code: i.path.slice(parentPath(i.path).length).replace(/^\./, ""), ...(at ? { at } : {}) }] };
    if (i.kind === "wrong-type") return { actual: ["accepts ", accepted(i.expected)], expected: ["must accept ", value(union ?? i.actual ?? "?")] };
  }
  switch (i.kind) {
    case "missing":
      return { actual: ["missing"], expected: [required(i.expected)] };
    case "rename":
      return { actual: ["unknown name"], expected: ["did you mean ", { code: i.expected, ...(at ? { at } : {}) }, "?"] };
    case "unknown-prop":
      return { actual: i.actual ? [value(i.actual)] : ["supplied"], expected: i.expected === "{…}" ? ["no such property"] : ["not part of ", accepted(i.expected)] };
    default:
      return { actual: [value(union ?? i.actual ?? "?")], expected: [required(i.expected)] };
  }
}

export const plainParts = (parts: Part[]) => parts.map((x) => (typeof x === "string" ? x : x.code)).join("");

/** How much of a union fails, in words, for where the type itself cannot show it. Nothing when all of it does: then the type is what is wrong. */
export function unionNote(i: Issue): string {
  const u = i.union;
  if (!u || u.members.length === u.size) return "";
  const n = u.members.length;
  if (n === 1) return `${clip(u.members[0]!.label, 48)} ${i.input ? "is not accepted" : "is incompatible"}`;
  return `${n} of ${u.size} members ${i.input ? "not accepted" : "incompatible"}`;
}

export function headline(e: Explained) {
  const { truncated } = e.result;
  const issues = combined(e.result.issues);
  if (e.object) return issues.length === 1 ? "1 property doesn't exist" : `${issues.length} properties don't exist`;
  // One row that is a whole group of union members: the members are the news, not the count of rows.
  const only = issues.length === 1 && !truncated ? issues[0]! : undefined;
  if (only?.union && unionNote(only)) return capital(unionNote(only));
  return `${issues.length}${truncated ? "+" : ""} mismatch${issues.length === 1 && !truncated ? "" : "es"}`;
}

/** `a.b` for `a.b.c`: the object a problem sits in (dots inside brackets or parentheses do not count). */
export function parentPath(p: string): string {
  let depth = 0;
  for (let k = p.length - 1; k > 0; k--) {
    if (p[k] === "]" || p[k] === ")") depth++;
    else if (p[k] === "[" || p[k] === "(") depth--;
    else if (p[k] === "." && depth === 0) return p.slice(0, k);
  }
  return "";
}

export interface Cluster {
  /** Shared parent path; empty for top-level properties. For a function: the function, with what it returns and is passed as items. */
  parent: string;
  items: Issue[];
}

/** The top-level property: `onClick`, `onClick()` and `onClick(event).target` belong together. */
const topKey = (i: Issue) => /^[^.(]*/.exec(displayPath(i))![0] || displayPath(i);

/**
 * Problems in the order the required type declares them, which is also the order TypeScript checks, so the first row is
 * what its message talks about. Everything under one top-level property stays together, and so do siblings.
 */
export function clusters(found: Issue[]): Cluster[] {
  const issues = combined(found);
  const tops = [...new Set(issues.map(topKey))];
  const siblings = new Map<string, Issue[]>();
  for (const i of issues) {
    // What a function returns and every property of what it is passed belong to that one function.
    const key = functionOf(displayPath(i)) || parentPath(displayPath(i)) || `\0${displayPath(i)}`;
    siblings.set(key, [...(siblings.get(key) ?? []), i]);
  }
  return [...siblings.entries()]
    .map(([key, items]) => ({ parent: key.startsWith("\0") ? "" : key, items }))
    .sort((a, b) => tops.indexOf(topKey(a.items[0]!)) - tops.indexOf(topKey(b.items[0]!)));
}
export const ordered = (issues: Issue[]) => clusters(issues).flatMap((c) => c.items);

/** `all 12 members of ShortcutName`, `2 of 5 union members`. */
export function unionPhrase(u: UnionGroup, name: (n: string) => string = (n) => n): string {
  const n = u.members.length;
  const count = n !== u.size ? `${n} of ${u.size}` : n === 2 ? "both" : `all ${n}`;
  return `${count} ${u.name ? `members of ${name(u.name)}` : "union members"}`;
}

const ALTERNATIVE_LEAD: Record<Alternative["basis"], string> = {
  "same-name": "Exists at",
  "similar-name": "Did you mean",
  typescript: "Did you mean",
};

const lineList = (lines: number[]) => `${lines.length === 1 ? "line" : "lines"} ${[...new Set(lines)].join(", ")}`;

/** "same mismatch on lines 4, 9" for an explanation shared by several lines. */
export const sitesPhrase = (e: Explained) => (e.sites && !e.object ? `same mismatch on ${lineList(e.sites.map((s) => s.line))}` : "");

/** Comma list broken into lines of readable length; nothing is dropped. */
export function wrapList(items: string[], width = 96): string[] {
  const out: string[] = [];
  for (const item of items) {
    const last = out[out.length - 1];
    if (last !== undefined && last.length + item.length + 2 <= width) out[out.length - 1] = `${last}, ${item}`;
    else out.push(item);
  }
  return out;
}

/** The further lines a problem needs in the plain-text report. */
export function reportExtras(i: Issue): string[] {
  const out: string[] = [];
  if (i.union) out.push(...wrapList(i.union.members.map((m) => m.label)));
  // Every variant, or the ones a condition already names: nothing left to list.
  if (i.within && !i.when && i.within.members.length < i.within.size) out.push(`in ${unionPhrase(i.within)}:`, ...wrapList(i.within.members.map((m) => m.label)));
  const place = locationOf(i);
  if (place) out.push(`Exists at ${place.path}: ${place.type}`);
  if (i.kind === "no-property") {
    for (const a of i.alternatives ?? []) out.push(`${ALTERNATIVE_LEAD[a.basis]} ${a.path}${a.basis === "same-name" ? "" : "?"} (${a.type})`);
    if (i.onMembers?.when) out.push(`Exists when ${whenText(i.onMembers.when)}`);
    if (i.onMembers) out.push(`exists on: ${i.onMembers.has.join(", ")}`, `not on: ${i.onMembers.lacks.join(", ")}`);
    if (i.uses) out.push(`used on ${lineList(i.uses.map((u) => u.line))}`);
  }
  return out;
}

/** The path as shown: root values take their name, and a misnamed parameter property is listed under the name the code reads. */
export function displayPath(i: Issue): string {
  let path = i.input && i.kind === "rename" ? join(parentPath(i.path), i.expected) : i.path;
  if (i.subject !== undefined && /^(?:$|\(|\[)/.test(path)) path = i.subject + path;
  return path || "value";
}

/** The path in words that cannot be mistaken for code that runs: `onChange › event.id`, not `onChange(event).id`. */
export const pathLabel = (i: Issue) => readable(displayPath(i));

/** A row's name under its group's heading. */
const labelWithin = (c: Cluster, i: Issue) => readable(displayPath(i).slice(c.parent.length));

/** "923 other parts match" is noise when the target has hundreds of props (React's ComponentProps), so only say it when it's small. */
export function matchedPhrase(n: number, issues: Issue[] = []): string {
  if (n === 0) return "";
  if (n > 50) return "everything else matches";
  // Name what was counted when that is one kind of thing.
  const [one, many] = issues.length && issues.every((i) => i.union) ? ["union member", "union members"] : issues.some((i) => i.union || i.within) ? ["value", "values"] : ["property", "properties"];
  return n === 1 ? `1 other ${one} matches` : `${n} other ${many} match`;
}

/** Plain-text one-liner for a problem (the copied report). */
export function plainDetail(i: Issue): string {
  if (i.kind === "no-property") return `not on ${i.expected}`;
  const { actual, expected } = sides(i);
  const some = unionNote(i);
  return `actual: ${plainParts(actual)}${some ? ` (${some})` : ""}, expected: ${plainParts(expected)}`;
}

export const gotoUri = (loc: Loc) => `command:typetangle.goto?${encodeURIComponent(JSON.stringify([loc.file, loc.start]))}`;
const sameLoc = (a?: Loc, b?: Loc) => !!a && !!b && a.file === b.file && a.start === b.start;

/** Splits a type on its top-level `|` (not the ones inside <>, (), [] or {}). */
function unionMembers(t: string): string[] {
  const parts: string[] = [];
  let depth = 0, start = 0, quote = "";
  for (let k = 0; k < t.length; k++) {
    const ch = t[k]!;
    if (quote) {
      if (ch === quote && t[k - 1] !== "\\") quote = "";
    } else if (ch === '"' || ch === "'" || ch === "`") quote = ch;
    else if ("<([{".includes(ch)) depth++;
    else if (">)]}".includes(ch)) depth--;
    else if (ch === "|" && depth === 0) {
      parts.push(t.slice(start, k).trim());
      start = k + 1;
    }
  }
  parts.push(t.slice(start).trim());
  return parts;
}

/** Shortens a long type for a narrow place: a union keeps its first members and counts the rest. */
export function clipType(t: string, max = 80): string {
  if (t.length <= max) return t;
  const members = unionMembers(t);
  if (members.length > 2) {
    let out = "";
    let n = 0;
    for (const m of members) {
      if (out.length + m.length + 3 > max && n >= 1) break;
      out += (out ? " | " : "") + m;
      n++;
    }
    if (n < members.length) return `${out} | …(+${members.length - n})`;
  }
  return t.slice(0, max - 1) + "…";
}

/** `children[].children[].children[].weight` -> `children[]×3.weight`: a recursive structure should not eat the line. */
export function collapseRuns(p: string): string {
  const segs = p.split(".");
  const out: string[] = [];
  for (let i = 0; i < segs.length; ) {
    let j = i;
    while (j < segs.length && segs[j] === segs[i]) j++;
    out.push(j - i >= 3 ? `${segs[i]}×${j - i}` : segs.slice(i, j).join("."));
    i = j;
  }
  return out.join(".");
}

/** Shortens a long dotted path in the middle, at segment boundaries: `settings.….channelOverrides.mutedUntil`. */
export function clipPath(p: string, max = 56): string {
  p = collapseRuns(p);
  if (p.length <= max) return p;
  const segs = p.split(".");
  if (segs.length === 1) return midClip(p, max); // a single long name: keep both ends
  const head = segs[0]!;
  const leaf = segs[segs.length - 1]!;
  if (segs.length === 2) return `${midClip(head, Math.max(8, max - leaf.length - 1))}.${leaf}`; // nothing to elide but the parent's own name
  // 1. Keep the top-level key (it names the cluster) and as many trailing segments as fit; the middle becomes "…".
  let from = segs.length - 1;
  while (from > 1 && head.length + 3 + segs.slice(from - 1).join(".").length <= max) from--;
  if (head.length + 3 + leaf.length <= max) return `${head}.….${segs.slice(from).join(".")}`;
  // 2. The top-level key is itself too long: start with "…" and keep the trailing whole segments.
  from = segs.length - 1;
  while (from > 0 && 1 + segs.slice(from - 1).join(".").length <= max) from--;
  const out = `…${segs.slice(from).join(".")}`;
  return out.length > max ? `…${out.slice(-(max - 1))}` : out;
}

/** What has to be known about a row besides its two types. Conditions are code; everything else is words, which may contain some. */
export type Context = (string | { code: string; at?: Loc })[];

/** The condition or the guess a row depends on. Said once when all rows share it. */
export function conditionOf(i: Issue): Context | undefined {
  if (i.when) return ["When ", { code: whenText(i.when, i.path) }];
  return i.closest ? ["Closest variant: ", { code: i.closest }] : undefined;
}

const MAX_VARIANT_NAME = 48;
/** Few enough variants to name them instead of counting them. */
const variantNames = (u: UnionGroup) => (u.members.length <= 3 && u.members.every((m) => m.label.length <= MAX_VARIANT_NAME) ? u.members : undefined);

export function contextOf(i: Row, shared?: string): Context[] {
  const out: Context[] = [];
  const condition = conditionOf(i);
  if (condition && plainContext(condition) !== shared) out.push(condition);
  if (i.within && !i.when && i.within.members.length < i.within.size) {
    const named = variantNames(i.within);
    // One variant without a name of its own: its shape would say more than the row it qualifies.
    if (named || i.within.members.length > 1) out.push(named ? ["Only for ", ...named.flatMap((m, k) => [...(k ? [", "] : []), { code: m.label, ...(m.loc ? { at: m.loc } : {}) }])] : [`In ${unionPhrase(i.within)}`]);
  }
  if (i.hint) out.push(i.hint.fits ? ["Did you mean ", { code: i.hint.name }, "?"] : ["Similar property: ", { code: i.hint.name }, " · incompatible type"]);
  if (i.lookalikes) out.push([i.lookalikes.length === 1 ? "Similar property: " : "Similar properties: ", ...i.lookalikes.flatMap((x, k) => [...(k ? [", "] : []), { code: x.name, ...(x.loc ? { at: x.loc } : {}) }]), i.lookalikes.length === 1 ? " · incompatible type" : " · incompatible types"]);
  if (i.lacking) out.push([`${i.lacking.length} properties missing: ${i.lacking.slice(0, 4).join(", ")}, …`]);
  if (i.elements) out.push([`In ${i.elements.count} of ${i.elements.of} elements`]);
  if (i.note) out.push([capital(i.note)]);
  return out;
}
export const plainContext = (c: Context) => c.map((x) => (typeof x === "string" ? x : x.code)).join("");
/** The same in plain text, for the copied report. */
export const contextText = (i: Row) => [...contextOf(i).map(plainContext), ...(i.also && !i.whole ? [i.also] : [])];

// ---------------------------------------------------------------- types

const PRIMITIVES = new Set(["string", "number", "boolean", "bigint", "symbol", "object", "any", "unknown", "never", "void"]);
type Tone = "str" | "num" | "bool" | "nil" | "kw" | "type";
interface Token {
  text: string;
  tone?: Tone;
  at?: Loc;
}
const TYPE_TOKEN = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|[A-Za-z_$][\w$]*|-?\d+(?:\.\d+)?\b/g;

/** A printed type in pieces. A name is a type only when the checker said so (`names`), never by how it is spelled. */
function tokens(text: string, names?: TypeNames): Token[] {
  const out: Token[] = [];
  let last = 0;
  for (const m of text.matchAll(TYPE_TOKEN)) {
    const word = m[0];
    const key = /^\s*\??\s*[:(]/.test(text.slice(m.index + word.length)); // a property, parameter or method
    const known = !key && names && Object.hasOwn(names, word);
    const tone: Tone | undefined = /^["'`]/.test(word) ? "str" : /^-?\d/.test(word) ? "num" : key ? undefined : word === "undefined" || word === "null" ? "nil" : word === "true" || word === "false" ? "bool" : PRIMITIVES.has(word) ? "kw" : known ? "type" : undefined;
    if (!tone) continue;
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    const at = known ? names[word] : undefined;
    out.push({ text: word, tone, ...(at ? { at } : {}) });
    last = m.index + word.length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** Tokens that lead to the same place: a name with a definition by itself, and everything between two of those together. */
function runs(list: Token[]): Token[][] {
  const out: Token[][] = [];
  for (const x of list) {
    const last = out.at(-1);
    if (last && !x.at && !last[0]!.at) last.push(x);
    else out.push([x]);
  }
  return out;
}

/** The members that fit in `max` characters, in their own order. The ones that do not fit the target come first: they are the point. */
function clipMembers(members: TypeMember[], max: number): { shown: TypeMember[]; hidden: number; told: boolean } {
  const keep = new Set<TypeMember>();
  let left = max;
  for (const m of [...members.filter((x) => x.fails), ...members.filter((x) => !x.fails)]) {
    if (keep.size && m.text.length + 3 > left) continue;
    keep.add(m);
    left -= m.text.length + 3;
  }
  return { shown: members.filter((m) => keep.has(m)), hidden: members.length - keep.size, told: members.every((m) => !m.fails || (keep.has(m) && m.text.length <= max)) };
}

interface Written {
  /** The name of the union, when it has one. */
  name?: { text: string; at?: Loc };
  /** Its members, marked. Without them the type is `code`. */
  members?: TypeMember[];
  hidden: number;
  code: string;
  /** Nothing about which members fail is left to be said in words. */
  told: boolean;
}

/** How a value's type is written: with the members that do not fit marked in place, when only some do not. */
function written(i: Row, x: Exclude<Part, string>, max: number): Written {
  const u = x.own ? i.union : undefined;
  const plain = { hidden: 0, code: clipType(x.code, max) };
  // `Status | undefined` has the name among its members, where it cannot show which of its own are wrong.
  const inside = !!u?.name && !!x.members?.some((m) => m.text === u.name);
  const name = u?.name && !inside ? { text: u.name, ...(u.decl ? { at: u.decl } : {}) } : undefined;
  const marked = !!x.members?.some((m) => m.fails) && x.members.some((m) => !m.fails);
  // All of it fails: the type as such is what is wrong, and its name says more than its members.
  if (!x.members || !marked) return { ...plain, ...(name ? { name } : {}), told: !(u && partly(i)) };
  const { shown, hidden, told } = clipMembers(x.members, max);
  // A name can carry no marks. Its members are written out beside it only when all of them fit there.
  if (name && hidden) return { ...plain, name, told: false };
  return { ...plain, ...(name ? { name } : {}), members: shown, hidden, told: told && !(inside && partly(i)) };
}

/** Keeps both ends of a long name: `organizationDisplayName…LegalDocuments`. */
export function midClip(s: string, max: number): string {
  if (s.length <= max) return s;
  const keep = max - 1;
  let head = Math.ceil(keep * 0.55);
  let tail = s.length - (keep - head);
  // Between two words of the name when one ends nearby, rather than inside one.
  const starts = (k: number) => /[a-z0-9][A-Z]|[^A-Za-z0-9]./.test(s.slice(k - 1, k + 1));
  for (let k = head; k > head - 9 && k > 1; k--) if (starts(k)) { head = k; break; }
  for (let k = tail; k < tail + 9 && k < s.length - 1; k++) if (starts(k)) { tail = k; break; }
  return `${s.slice(0, head)}…${s.slice(tail)}`;
}

export const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1) + "…" : s);

const code = (s: string, max = 80) => {
  const t = clipType(s, max);
  if (!t.includes("`")) return `\`${t}\``;
  const fence = "`".repeat(Math.max(...t.match(/`+/g)!.map((run) => run.length)) + 1); // longer than any run inside, so nothing in a type can end it
  return `${fence} ${t} ${fence}`;
};

/** Every character that means something in markdown or HTML, or could start a link, as an entity: safe inside a raw tag. */
const mdRaw = (t: string) => t.replace(/\s+/g, " ").replace(/[^\w ]|_/g, (c) => (c.charCodeAt(0) < 128 ? `&#${c.charCodeAt(0)};` : c));
const mdEsc = (t: string) => t.replace(/[\\[\]*_`<>$|]/g, (c) => `&#${c.charCodeAt(0)};`);
const dim = (s: string) => `<span style="color:var(--vscode-descriptionForeground);">${s}</span>`;
const linked = (label: string, loc: Loc | undefined, title: string) => (loc ? `[${label}](${gotoUri(loc)} "${title}")` : label);

/** The hover is enough to understand the error under the cursor; the panel is the full comparison. */
const MAX_HOVER_ROWS = 3;
/** Names listed in one sentence before the rest are counted. */
const MAX_NAMES = 4;

/** The panel's icons, as the codicons a hover can show. */
const GLYPH: Record<Issue["kind"], { icon: string; color: string }> = {
  "wrong-type": { icon: "error", color: "editorError" },
  missing: { icon: "add", color: "editorInfo" },
  "maybe-undefined": { icon: "warning", color: "editorWarning" },
  "unknown-prop": { icon: "remove", color: "editorWarning" },
  rename: { icon: "arrow-swap", color: "editorWarning" },
  "no-property": { icon: "circle-slash", color: "editorError" },
};
const glyph = (kind: Issue["kind"]) => `<span style="color:var(--vscode-${GLYPH[kind].color}-foreground);">$(${GLYPH[kind].icon})</span>`;

/** Words, not a bare icon: VS Code gives a markdown link no accessible name from its tooltip. */
const openLink = (e: Explained) =>
  `[Open comparison](command:typetangle.showPanel?${encodeURIComponent(JSON.stringify([e.fileName, e.start]))} "Every mismatch, with links into the code")`;

/** The words a side starts with, as the start of a cell. */
const opened = (parts: Part[]) => parts.map((x, k) => (k === 0 && typeof x === "string" ? capital(x) : x));

const TONE_COLOR: Partial<Record<Tone, string>> = {
  str: "debugTokenExpression-string",
  num: "debugTokenExpression-number",
  bool: "debugTokenExpression-boolean",
  type: "symbolIcon-interfaceForeground",
};

/**
 * A type in the hover. A markdown code span can hold neither colors nor links, so one with names, values or members to mark
 * is written as the HTML that VS Code lets through: `<code>`, and `<span>` with theme colors.
 */
function typeMd(text: string, o: { names?: TypeNames | undefined; at?: Loc | undefined; members?: { shown: TypeMember[]; hidden: number } | undefined } = {}): string {
  const all = tokens(text, o.names);
  if (!o.members && !all.some((x) => x.tone && TONE_COLOR[x.tone])) return linked(code(text, Infinity), o.at, "Go to declaration");
  const piece = (x: Token, bad: boolean) => {
    const color = x.tone && TONE_COLOR[x.tone];
    const style = `${color ? `color:var(--vscode-${color});` : ""}${bad ? "background-color:var(--vscode-inputValidation-errorBackground);" : ""}`;
    const body = bad ? `<strong>${mdRaw(x.text)}</strong>` : mdRaw(x.text);
    return style ? `<span style="${style}"${bad ? ' title="Not assignable to the expected type"' : ""}>${body}</span>` : body;
  };
  // A name goes to its definition; the rest of the type to where the property is declared.
  const run = (list: Token[], bad: boolean) =>
    runs(list)
      .map((some) => {
        const own = some[0]!.at;
        const inner = some.map((x) => piece(x, bad)).join("");
        return own ? linked(inner, own, "Go to definition") : linked(inner, o.at, "Go to declaration");
      })
      .join("");
  const body = o.members
    ? o.members.shown.map((m) => run(tokens(m.text, o.names), m.fails)).join(mdRaw(" | ")) + (o.members.hidden ? mdRaw(` | …(+${o.members.hidden})`) : "")
    : run(all, false);
  return `<code>${body}</code>`;
}

/** Actual or expected as markdown: the words plain, the types as code. */
function sideMd(i: Row, parts: Part[], max: number): { md: string; told: boolean } {
  let told = !partly(i);
  const md = parts
    .map((x) => {
      if (typeof x === "string") return mdEsc(x);
      const w = written(i, x, x.members ? Math.max(max, 64) : max);
      if (x.own) told = w.told;
      const name = w.name ? typeMd(w.name.text, { names: { [w.name.text]: w.name.at ?? null } }) : "";
      if (name && !w.members) return name;
      return (name ? `${name} = ` : "") + typeMd(w.code, { names: x.names, at: x.at, members: w.members && { shown: w.members, hidden: w.hidden } });
    })
    .join("");
  return { md, told };
}

/** A context line as markdown. */
const contextMd = (c: Context) => c.map((x) => (typeof x === "string" ? mdEsc(x) : linked(code(x.code, 100), x.at, "Go to this property"))).join("");

/** Where this is in the reader's code. For something missing, that is the property it is missing from. */
const mineLoc = (i: Issue) => (i.input ? i.target : i.source) ?? i.trail?.filter((s) => s.mine).pop()?.mine ?? i.parent?.source;
/** The reader's own code first: that is what they came to change. The other side only when there is nothing else. */
const ownLoc = (i: Issue) => mineLoc(i) ?? (i.input ? i.source : i.target);

/** Where the thing at `path`, which these rows are all inside, is in the reader's code; else where it is required. */
function stopAt(rows: Issue[], path: string): Loc | undefined {
  // `items[]` and `control<T>` are the property before the bracket.
  const names = [path, path.replace(/(?:\[[^\]"]*\]|<[^>]*>)+$/, "")];
  for (const name of names) {
    const stops = rows.flatMap((i) => i.trail?.filter((s) => s.path === name) ?? []);
    const loc = stops.find((s) => s.mine)?.mine ?? stops.find((s) => s.theirs)?.theirs;
    if (loc) return loc;
  }
  return undefined;
}

/** The name of a row, its last part bold and linked. */
function nameMd(i: Issue, label = pathLabel(i)): string {
  const [lead, leaf] = splitLabel(clipPath(label, 48));
  return (lead ? dim(mdEsc(lead)) : "") + linked(`**${mdEsc(leaf)}**`, ownLoc(i), "Go to the code");
}

/** "a, b and c", "a, b, c, d and 3 more". */
function nameList(names: string[], conjunction = "and"): string {
  const shown = names.length > MAX_NAMES + 1 ? names.slice(0, MAX_NAMES) : names;
  const all = shown.length < names.length ? [...shown, `${names.length - shown.length} more`] : shown;
  return all.length < 2 ? all.join("") : `${all.slice(0, -1).join(", ")} ${conjunction} ${all[all.length - 1]}`;
}

/** Whether two paths are the same place, as far as the shorter one goes. `items[]` is any `items[2]`, and `meta[key]` any `meta.a`. */
function samePlace(a: string, b: string, whole = false): boolean {
  const [x, y] = [steps(a), steps(b)];
  if (whole && x.length !== y.length) return false;
  return x.slice(0, y.length).every((s, k) => s.text === y[k]!.text || s.kind === "any" || y[k]!.kind === "any");
}
const isInside = (path: string, outer: string) => steps(path).length >= steps(outer).length && samePlace(path, outer);

/** The findings at or under the property a diagnostic points at, or else the one it is part of. */
function pointedAt(issues: Row[], r: DiagnosticRange): Row[] {
  const path = r.path;
  if (path === undefined) return issues;
  const inside = issues.filter((i) => isInside(i.path, path));
  if (inside.length) return inside;
  // TypeScript sometimes goes a step further in than the comparison: `offset.x` when all of `offset` is another kind of thing.
  const around = issues.filter((i) => samePlace(i.path, path));
  const nearest = Math.max(0, ...around.map((i) => steps(i.path).length));
  return around.filter((i) => steps(i.path).length === nearest);
}

/**
 * What one diagnostic is about. A card covers everything wrong with a value, which can be many diagnostics: this one has
 * what its squiggle is on, less what has a squiggle of its own further in. The rest is for the panel, not to be counted here.
 */
function inDiagnostic(e: Explained, r: DiagnosticRange): Row[] {
  const issues = ordered(e.result.issues);
  const depth = (x: DiagnosticRange) => (x.path === undefined ? 0 : steps(x.path).length);
  const further = new Set(e.ranges.filter((x) => depth(x) > depth(r) && (r.path === undefined || isInside(x.path!, r.path))).flatMap((x) => pointedAt(issues, x)));
  const own = pointedAt(issues, r).filter((i) => !further.has(i));
  // The name that is not expected and the similar one that is missing beside it are two halves of one mistake.
  const halves = issues.filter(
    (i) => i.kind === "missing" && !own.includes(i) && i.lookalikes && own.some((o) => o.kind === "unknown-prop" && parentPath(o.path) === parentPath(i.path) && i.lookalikes!.some((x) => x.name === leafName(o))),
  );
  return [...own, ...halves];
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, k) => x === b[k]);
/** Index signatures, list elements and type arguments have no name in TypeScript's chain, so they are left out on both sides. */
const namesIn = (path: string) => steps(path).filter((s) => s.kind === "prop" || s.kind === "index").map((s) => (s.text.startsWith('["') ? (JSON.parse(s.text.slice(1, -1)) as string) : s.text));

const leafName = (i: Issue) => namesIn(i.path).at(-1) ?? "";
const partly = (i: Issue) => !!i.union && i.union.members.length < i.union.size;
/** The name an unexpected property was probably meant to have. */
const hinted = (i: Issue) => (i.kind === "rename" ? i.expected : i.hint?.fits ? i.hint.name : undefined);

/**
 * Whether TypeScript's message is already as easy to read as ours would be: a plain sentence about this very value, or about
 * these very properties, with nothing to add to it.
 */
function isPlain(rows: Row[], r: DiagnosticRange): boolean {
  const { told } = r;
  if (told.structural) return false;
  return rows.every((i) => {
    if (i.input || i.also || i.lookalikes || locationOf(i) || (i.within && i.within.members.length < i.within.size)) return false;
    if (hinted(i)) return told.suggests;
    // TypeScript names the first member that does not fit; the others are news.
    if ((i.union && partly(i) && i.union.members.length > 1) || i.hint || i.note || i.elements) return false;
    if (i.kind === "missing") return told.missing.includes(leafName(i));
    if (i.kind === "unknown-prop") return told.excess === leafName(i);
    return rows.length === 1 && samePlace(i.path, r.path ?? "", true);
  });
}

/** The context all rows share, so it is said once above them. */
function sharedContext(rows: Row[]): Context | undefined {
  const first = conditionOf(rows[0]!);
  return first && rows.length > 1 && rows.every((i) => plainContext(conditionOf(i) ?? []) === plainContext(first)) ? first : undefined;
}

/** What a value is called when it is spoken of as a whole: `settings`, `<Button>`, `return value of start`. */
function groupName(e: Explained): string | undefined {
  const s = e.subject;
  if (s?.kind === "return") {
    const fn = s.title.find((x) => typeof x !== "string");
    return fn && typeof fn !== "string" ? `the return value of ${code(fn.code, 48)}` : "the return value";
  }
  if (s && !/^argument \d+$/.test(s.name)) return code(s.name, 48);
  return !s && e.rootLabel ? code(shortRoot(e.rootLabel), 48) : undefined;
}

/** What else is wrong with the same value, for an error that needs no explanation itself. */
function othersLine(e: Explained, rows: Row[]): string | undefined {
  const n = ordered(e.result.issues).length - rows.length;
  if (n < 1) return undefined;
  const name = groupName(e);
  return `${n}${e.result.truncated ? "+" : ""} other issue${n === 1 && !e.result.truncated ? "" : "s"}${name ? ` in ${name}` : ""}`;
}

/** One sentence that says more than a comparison would, when there is one: where it is, what it is called, what it was meant to be. */
function hoverFact(rows: Row[], r: DiagnosticRange): string | undefined {
  const first = rows[0]!;
  const place = locationOf(first);
  const notes = contextOf(first);
  const after = notes.length ? ` ${dim(`· ${notes.map(contextMd).join(" · ")}`)}` : "";
  const alike = (i: Row) => i.kind === "missing" && !i.input && !i.lookalikes && locationOf(i) && parentPath(i.path) === parentPath(first.path) && contextText(i).join() === contextText(first).join();
  if (place && rows.every((i) => alike(i) && parentPath(locationOf(i)!.path) === parentPath(place.path))) {
    const link = (i: Row, text: string) => linked(text, locationOf(i)!.loc, "Go to this property");
    if (rows.length === 1) return `${nameMd(first)} exists at ${link(first, code(place.path, 72))}${after}`;
    const lead = parentPath(displayPath(first));
    return `${lead ? dim(mdEsc(`${readable(lead)}: `)) : ""}${nameList(rows.map((i) => link(i, `**${mdEsc(splitLabel(pathLabel(i))[1])}**`)))} exist under ${code(parentPath(place.path), 72)}${after}`;
  }
  // The rest is about the one thing under the squiggle, next to a sentence that already names it.
  if (rows.length > 1 || r.told.structural || first.input || !samePlace(first.path, r.path ?? "", true)) return undefined;
  const meant = hinted(first);
  if (meant) return r.told.suggests ? undefined : `Did you mean ${linked(code(meant), first.kind === "rename" ? first.target : undefined, "Go to declaration")}?`;
  const u = first.union;
  // TypeScript widened the value to `string`. Its real type is the type of one property of the object that is wanted.
  if (u?.name && u.fits && !partly(first) && r.told.source !== u.name) return `${linked(code(u.name), u.decl, "Go to definition")} matches the expected ${code(u.fits)} property${after}`;
  return undefined;
}

/** Actual and expected as cells, and what is said under them. Types that look the same once shortened are written out as far as it takes. */
function cells(i: Row, shared: string | undefined): { sides: [string, string]; notes?: [string, string] } {
  const { actual, expected } = sides(i);
  let [has, needs] = [sideMd(i, opened(actual), 44), sideMd(i, opened(expected), 44)];
  const same = clipType(plainParts(actual), 44) === clipType(plainParts(expected), 44) || plainParts(actual) === "{…}";
  if (same && !i.input && i.full && i.full.actual !== i.full.expected) {
    const max = [44, 100, 400].find((n) => clipType(i.full!.actual, n) !== clipType(i.full!.expected, n)) ?? 100;
    const at = expected.find((x) => typeof x !== "string")?.at;
    const full = (text: string, names?: TypeNames, to?: Loc) => ({ md: typeMd(clipType(text, max), { names, at: to }), told: !partly(i) });
    [has, needs] = [full(i.full.actual, i.names?.actual), full(i.full.expected, i.names?.expected, at)];
  }
  const place = locationOf(i);
  const told = i.input ? needs.told : has.told;
  const notes = [
    ...(place ? [`Exists at ${linked(code(place.path, 56), place.loc, "Go to this property")}`] : []),
    ...(told ? [] : [mdEsc(failing(i)), ...(i.also ? [mdEsc(i.also)] : [])]),
    ...contextOf(i, shared).map(contextMd),
  ];
  const note = dim(notes.join(" · "));
  // A note goes with the side it is about: the union is on the accepting side only when the value comes in.
  return { sides: [has.md, needs.md], ...(notes.length ? { notes: i.input ? ["", note] : [note, ""] } : {}) };
}

/** The members that fail by name while the names are few, or else how many. */
function failing(i: Issue): string {
  const names = i.union?.members.map((m) => m.label).join(" | ") ?? "";
  return i.union && i.union.members.length > 1 && names.length <= 48 ? `${names} ${i.input ? "are not accepted" : "are incompatible"}` : unionNote(i);
}

/** What every row's path starts with, said once above them. A function is one thing, as in the panel. */
function commonPath(rows: Row[]): string {
  if (rows.length < 2) return "";
  const paths = rows.map(displayPath);
  const all = paths.map(steps);
  let n = 0;
  while (all.every((s) => s.length > n + 1 && s[n]!.text === all[0]![n]!.text && s[n]!.kind === all[0]![n]!.kind)) n++;
  while (n > 0 && all.some((s) => s[n]!.kind === "generic")) n--; // `control<T>` stays whole
  const common = n ? paths[0]!.slice(0, all[0]![n]!.at).replace(/\.$/, "") : "";
  return functionOf(common) ?? common;
}

/** The row TypeScript's message is about, first when it would otherwise be among those that are only counted. */
function primaryFirst(rows: Row[], r: DiagnosticRange): Row[] {
  const base = namesIn(r.path ?? "");
  const at = rows.findIndex((i) => {
    const path = namesIn(i.path);
    return i.kind === "missing" ? r.told.missing.includes(path.at(-1)!) && sameList([...base, ...r.told.names, path.at(-1)!], path) : r.told.names.length > 0 && sameList([...base, ...r.told.names], path);
  });
  return at < MAX_HOVER_ROWS ? rows : [rows[at]!, ...rows.slice(0, at), ...rows.slice(at + 1)];
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");

/** The panel's comparison, for the error under the cursor: the first rows, and how many there are. */
function hoverTable(e: Explained, all: Row[], r: DiagnosticRange, context: Context | undefined): { lines: string[]; more: string } {
  const rows = primaryFirst(all, r);
  const shown = rows.slice(0, MAX_HOVER_ROWS);
  const rest = rows.length - shown.length;
  const { truncated } = e.result;
  const parent = commonPath(rows);
  const total = `${rows.length}${truncated ? "+" : ""} mismatches`;
  const shared = context && plainContext(context);
  const above = [
    ...(parent ? [linked(mdEsc(clipPath(readable(parent), 56)), stopAt(rows, parent), "Go to the code")] : []),
    ...(parent || rest || truncated ? [total] : []),
    ...(context ? [contextMd(context)] : []),
  ];
  return {
    lines: [
      ...(above.length ? [dim(above.join(" · ")), ""] : []),
      `| | ${dim("Property")} | ${dim("Actual")} | ${dim("Expected")} |`,
      "|:-|:-|:-|:-|",
      ...shown.flatMap((i) => {
        const { sides, notes } = cells(i, shared);
        const name = nameMd(i, parent ? readable(displayPath(i).slice(parent.length)) : undefined);
        // VS Code centers cells and strips `valign`. With the note in a row of its own, the name and both types share a line.
        return [[glyph(i.kind), name, ...sides], ...(notes ? [["", "", ...notes]] : [])].map((row) => `| ${row.map(cell).join(" | ")} |`);
      }),
    ],
    more: rest || truncated ? `+${rest || ""}${truncated && rest ? "+" : ""} more` : "",
  };
}

/** A property that is not there: where it is, or what was probably meant, or when it exists. The rest is in TypeScript's message. */
function propertyLines(i: Issue): string[] {
  const link = (a: Alternative) => linked(code(a.path, 72), a.loc, "Go to this property");
  const of = (basis: Alternative["basis"]) => (i.alternatives ?? []).filter((a) => a.basis === basis);
  const [real, guessed] = [of("same-name"), of("similar-name")];
  const out: string[] = [];
  if (real.length) out.push(`Exists at ${nameList(real.map(link), "or")}`);
  else if (guessed.length && !of("typescript").length) out.push(`Did you mean ${nameList(guessed.map(link), "or")}?`);
  if (i.onMembers?.when) out.push(`Exists when ${code(whenText(i.onMembers.when), 100)}`);
  // Without a test for it, the variants' names; a written-out shape says less than the comparison does.
  else if (i.onMembers?.has.every((m) => /^[\w$.]+(?:<.*>)?$/.test(m))) out.push(`Only on ${nameList(i.onMembers.has.map((m) => code(m, 40)))}`);
  return out;
}

/**
 * What goes under TypeScript's message for the error at this position (default: the first). Enough to understand it without
 * reading that message: a sentence when one says it, otherwise the comparison. Nothing when the message is a plain sentence itself.
 * Markdown; needs supportHtml, supportThemeIcons and trust for the typetangle commands.
 */
export function hoverMarkdown(e: Explained, offset = e.start): string | undefined {
  const under = e.ranges.filter((r) => offset >= r.start && offset <= r.start + r.length).sort((a, b) => a.length - b.length);
  const range = under[0] ?? e.ranges[0]!;
  if (e.object) {
    const asked = e.result.issues.find((i) => i.uses?.some((u) => u.start === range.start));
    const lines = asked ? propertyLines(asked) : [];
    return lines.length ? inOneLine(lines, openLink(e)) : undefined;
  }
  const rows = inDiagnostic(e, range);
  if (!rows.length) return undefined;
  const context = sharedContext(rows);
  const notices = [
    ...(e.overloaded ? [dim("Overloaded call: compared with one overload.")] : []),
    ...(e.result.incomplete ? ["$(warning) Too large to analyse fully: some mismatches may be missing."] : []),
  ];
  const fact = hoverFact(rows, range);
  if (fact) return inOneLine([fact, ...notices], openLink(e));
  if (isPlain(rows, range)) {
    const others = othersLine(e, rows);
    return others && `${others} · ${openLink(e)}`;
  }
  const { lines, more } = hoverTable(e, rows, range, context);
  return [...lines, "", [...notices, [more, openLink(e)].filter(Boolean).join(" &ensp; ")].join("  \n")].join("\n");
}

const inOneLine = (lines: string[], way: string) => (lines.length === 1 ? `${lines[0]} &ensp; ${way}` : [...lines, way].join("  \n"));

/** Short ghost text shown at the end of the error line. */
export function inlineText(e: Explained, max = 2): string {
  const issues = ordered(e.result.issues);
  if (issues.length === 1 && issues[0]!.union) return headline(e);
  const names = issues.map((i) => clipPath(pathLabel(i), 28)).join(", ");
  if (issues.length <= max || e.object) return clip(`${headline(e)}: ${names}`, 110);
  // Many problems: the kinds are what an end-of-line hint can say; the names are in the hover.
  const counts = new Map<string, number>();
  for (const i of issues) counts.set(KIND_TEXT[i.kind], (counts.get(KIND_TEXT[i.kind]) ?? 0) + 1);
  return `${headline(e)}: ${[...counts].map(([k, n]) => `${n} ${k.toLowerCase()}`).join(", ")}`;
}

// ---------------------------------------------------------------- titles

/** A piece of a card title: plain words, words that step back, or a name or type set as code. A type can lead to its declaration. */
export type Seg = string | { muted: string } | { code: string; tone?: "type"; at?: Loc };

const nameSeg = (i: Issue): Seg => {
  const at = ownLoc(i);
  return { code: clipPath(pathLabel(i), 72), ...(at ? { at } : {}) };
};

/** One problem: what is wrong and with which thing. The types are right underneath, so they are not said twice. */
function titleFor(e: Explained, i: Issue): Seg[] {
  const subject = e.subject;
  if (!i.path) {
    const who: Seg[] = subject?.title ?? [];
    if (subject?.kind === "return") return who.length > 1 ? [who[0]!, " returns the wrong type"] : ["The return value has the wrong type"];
    const said = i.kind === "maybe-undefined" ? `may be ${nullishWord(i)}` : "has the wrong type";
    if (subject?.kind === "argument") return ["Wrong ", ...who];
    return who.length ? [...who, ` ${said}`] : [`The value ${said}`];
  }
  const name = nameSeg(i);
  if (i.input) {
    if (i.kind === "missing") return [name, " is required but not passed in"];
    if (i.kind === "maybe-undefined") return [name, ` doesn't accept ${nullishWord(i)}`];
    if (i.kind === "rename") return [name, " is passed under another name"];
    return [name, " accepts the wrong type"];
  }
  switch (i.kind) {
    case "missing":
      return [name, " is missing"];
    case "maybe-undefined":
      return [name, ` may be ${nullishWord(i)}`];
    case "unknown-prop":
    case "rename":
      return [name, " isn't expected"];
    default:
      return [name, " has the wrong type"];
  }
}

/** `order: Order` helps; a whole function signature beside its own mismatches does not. That is in Details. */
const shortRoot = (label: string) => (label.includes("=>") ? label.split(":")[0]! : label);

/** The pieces that fit in `max` characters; the one that crosses the limit is cut. */
function clipSegs(segs: Seg[], max: number): Seg[] {
  const out: Seg[] = [];
  let left = max;
  for (const x of segs) {
    const text = segText(x);
    if (text.length > left) return [...out, { code: `${text.slice(0, Math.max(0, left - 1))}…` }];
    out.push(x);
    left -= text.length;
  }
  return out;
}

/** What the compared thing is, for a heading over several problems. */
function identity(e: Explained): Seg[] {
  if (e.subject && (e.subject.kind !== "variable" || !e.rootLabel)) return e.subject.title.map((x, k) => (k === 0 && typeof x === "string" ? capital(x) : x));
  if (!e.rootLabel) return [];
  return e.rootSegs ? clipSegs(shortRoot(e.rootLabel) === e.rootLabel ? e.rootSegs : e.rootSegs.slice(0, 1), 96) : [{ code: clip(shortRoot(e.rootLabel), 72) }];
}

/** A card's heading: the one problem in words, or what was compared and how much of it is wrong. */
export function summarize(e: Explained): Seg[] {
  const many = (n: number, what: string, who: Seg[]): Seg[] => (who.length ? [...who, { muted: ` · ${n} ${what}` }] : [`${n} ${what}`]);
  if (e.object) {
    const issues = e.result.issues;
    const { declared, label } = e.object;
    const type: Seg = declared?.name ? { code: clip(declared.name, 60), tone: "type", at: declared.loc } : { code: clip(label, 60), ...(declared?.titled ? { tone: "type", at: declared.loc } : {}) };
    const inside = !!e.object.declared?.inside;
    if (issues.length === 1) return [{ code: issues[0]!.path, ...(issues[0]!.source ? { at: issues[0]!.source } : {}) }, inside ? " doesn't exist on an object in " : " doesn't exist on ", type];
    return many(issues.length, "properties don't exist", inside ? ["An object in ", type] : [type]);
  }
  const issues = ordered(e.result.issues);
  if (issues.length === 1 && !e.result.truncated) return titleFor(e, issues[0]!);
  return many(issues.length, `${e.result.truncated ? "or more " : ""}mismatches`, identity(e));
}

const segText = (x: Seg) => (typeof x === "string" ? x : "muted" in x ? x.muted : x.code);
export const plainTitle = (segs: Seg[]) => segs.map(segText).join("");

// ---------------------------------------------------------------- panel

const html = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export interface PanelItem {
  explained: Explained;
  /** line text of the error, shown under the title */
  codeLine: string;
  active: boolean;
  index: number;
  /** 1-based line of a source location in the explained file, so rows can say where they really are */
  lineAt?: (loc: Loc) => number;
}

/** Text that may break where it reads well: at separators, and between the words of a long name rather than inside one. */
const wbr = (x: string) =>
  html(x)
    .replace(/([.[›])/g, "<wbr>$1")
    .replace(/[A-Za-z0-9]{18,}/g, (word) => word.replace(/([a-z0-9])([A-Z])/g, "$1<wbr>$2"));
/** The same inside a type: `name: T` stays together, and a line ends with its `|`. */
const typeBreaks = (x: string) => wbr(x).replace(/: /g, ":&nbsp;").replace(/ \| /g, "&nbsp;| ").replace(/([/_-])(?=\w)/g, "$1<wbr>");

/** Type text in the theme's colors. A name leads to its definition; the rest, when there is `at`, to where the property is declared. */
function typeHtml(text: string, names?: TypeNames, at?: Loc): string {
  const list = tokens(text, names);
  const piece = (x: Token) => (x.tone ? `<span class="t-${x.tone}">${typeBreaks(x.text)}</span>` : typeBreaks(x.text));
  if (!at && !list.some((x) => x.at)) return list.map(piece).join("");
  return runs(list)
    .map((run) => {
      const own = run[0]!.at;
      const inner = run.map(piece).join("");
      const said = run.map((x) => x.text).join("");
      if (own) return gotoLink(own, inner, "goto type", "Go to definition", `${said}, go to definition`);
      return /\w/.test(said) ? gotoLink(at, inner, "goto type", "Go to declaration", `${said}, go to declaration`) : inner;
    })
    .join("");
}
const typeCode = (t: string, names?: TypeNames, at?: Loc) => `<code>${typeHtml(t, names, at)}</code>`;

/** Path with its parent part muted and the last segment emphasised. */
function pathHtml(label: string): string {
  const [lead, leaf] = splitLabel(label);
  return `${lead ? `<span class="pre">${wbr(lead)}</span>` : ""}<b>${wbr(leaf)}</b>`;
}

/**
 * A way into the code. Inline text with the role of a link rather than a button, which would be one box that long types cannot
 * wrap through. `name` is what a screen reader says when the visible text is only a number, a symbol or part of a type.
 */
const gotoLink = (loc: Loc | undefined, text: string, cls: string, title: string, name?: string) =>
  loc ? `<span role="link" tabindex="0" class="${cls}" data-file="${html(loc.file)}" data-start="${loc.start}" title="${html(title)}"${name ? ` aria-label="${html(name)}"` : ""}>${text}</span>` : text;

const lineButton = (loc: Loc, line: number, text: string, cls: string) => gotoLink(loc, text, cls, `Go to line ${line}`, `Go to line ${line}`);

/** Member lists longer than this stay behind their count even when only some members fail. */
const OPEN_MEMBERS = 8;
/** A type written out past this is cut in the row and given in full behind a control. */
const LONG_TYPE = 160;
/** How much of a union is written out in a row. */
const LONG_UNION = 120;

const chip = (m: UnionGroup["members"][number]) => gotoLink(m.loc, `<code class="chip">${typeHtml(m.label)}</code>`, "goto", "Go to this member");
const chips = (list: UnionGroup["members"]) => `<span class="chips">${list.map(chip).join(" ")}</span>`;

const typeLink = (text: string, at: Loc | undefined, title: string) => gotoLink(at, `<code>${wbr(text)}</code>`, "goto type", title);

/** A member that does not fit, marked where it stands: tinted and underlined as errors are, and said for a screen reader. */
const failingHtml = (content: string, i: Issue) => {
  const said = i.input ? "Not accepted here" : "Not assignable to the expected type";
  return `<span class="bad" title="${said}">${content}<span class="sr"> (${i.input ? "not accepted" : "incompatible"})</span></span>`;
};

/** One side of a row, and what is left to be said in words because the type written there cannot show it. */
function sideHtml(i: Row, parts: Part[]): { text: string; told: boolean; cut: string[] } {
  let told = !partly(i);
  const cut: string[] = [];
  const text = opened(parts)
    .map((x) => {
      if (typeof x === "string") return x === "Missing" ? `<span class="absent">${x}</span>` : `<span class="dim">${html(x)}</span>`;
      const w = written(i, x, x.members ? LONG_UNION : LONG_TYPE);
      if (x.own) told = w.told;
      const full = x.members ? x.members.map((m) => m.text).join(" | ") : x.code;
      if (w.name && !w.members) cut.push(`${w.name.text} = ${full}`);
      else if (w.hidden || w.code !== x.code) cut.push(full);
      const name = w.name ? `<code>${gotoLink(w.name.at, `<span class="t-type">${wbr(w.name.text)}</span>`, "goto type", "Go to definition")}${w.members ? " = " : ""}</code>` : "";
      if (name && !w.members) return name;
      if (!w.members) return typeCode(w.code, x.names, x.at);
      const members = w.members.map((m) => (m.fails ? failingHtml(typeHtml(m.text, x.names), i) : typeHtml(m.text, x.names)));
      return `${name}<code>${[...members, ...(w.hidden ? [`…(+${w.hidden})`] : [])].join("&nbsp;| ")}</code>`;
    })
    .join("");
  return { text, told, cut };
}

/** Tests joined by `||` and `&&`, each of which stays on one line while there is room for it. */
const conditionHtml = (code: string) => `<code>${code.split(/(?<= (?:\|\||&&)) /).map((x) => `<span class="nw">${typeHtml(x)}</span>`).join(" ")}</code>`;

/** A context line: its words, and the code in them. */
const contextHtml = (c: Context) => c.map((x) => (typeof x === "string" ? html(x) : gotoLink(x.at, conditionHtml(x.code), "goto", "Go to this property"))).join("");

interface Compared {
  actual: string;
  expected: string;
  /** Every member of a union, behind a control, when showing them all at once would be a wall. */
  more?: string;
}

/** Actual and expected with everything that qualifies them; unions go beside whichever side they are on. */
function compared(i: Row, o: { shared: string | undefined; id: string }): Compared {
  const value = sides(i);
  const [has, needs] = [sideHtml(i, value.actual), sideHtml(i, value.expected)];
  const told = i.input ? needs.told : has.told;
  let beside = "";
  let more: string | undefined;
  const behind = (label: string, content: string) => {
    more = `<div class="all" id="${o.id}" hidden>${content}</div>`;
    return `<button type="button" class="toggle" aria-expanded="false" aria-controls="${o.id}">${label}</button>`;
  };
  if (i.union && !told) {
    // The type as written here has no room for the marks, so the members are named beside it.
    const u = i.union;
    if (u.members.length > OPEN_MEMBERS) beside = behind(html(unionNote(i)), chips(u.members));
    else if (u.members.length === 1) beside = `<span class="note">${chip(u.members[0]!)} ${i.input ? "is not accepted" : "is incompatible"}</span>`;
    else beside = `<span class="note">${html(unionNote(i))}:</span>${chips(u.members)}`;
  } else if (i.union && !partly(i) && !i.union.name && (i.input ? needs : has).cut.length) beside = behind(`all ${i.members?.length ?? i.union.size} members`, chips(i.union.members));
  else if ([...has.cut, ...needs.cut].some((t) => !i.union?.name || !t.startsWith(`${i.union.name} = `))) beside = behind("whole type", [...has.cut, ...needs.cut].map((t) => `<div>${typeCode(t, { ...i.names?.actual, ...i.names?.expected })}</div>`).join(""));
  if (i.within && !i.when && i.within.members.length < i.within.size && i.within.members.length > 1 && !variantNames(i.within) && !more) beside += behind(html(`In ${unionPhrase(i.within)}`), chips(i.within.members));
  const place = locationOf(i);
  const where = place ? `<span class="note">Exists at ${typeLink(place.path, place.loc, "Go to this property")}</span>` : "";
  const counted = i.within && more ? `In ${unionPhrase(i.within)}` : undefined;
  const notes = [...contextOf(i, o.shared).filter((c) => plainContext(c) !== counted).map(contextHtml), ...(i.also && !told ? [html(i.also)] : [])].map((t) => `<span class="note">${t}</span>`).join("");
  const [actual, expected] = i.input ? [has.text + where, needs.text + beside + notes] : [has.text + where + beside + notes, needs.text];
  return { actual, expected, ...(more ? { more } : {}) };
}

const kindCell = (i: Issue) => `<span class="k" title="${html(kindText(i))}">${iconSvg(i.kind)}<span class="sr">${html(kindText(i))}: </span></span>`;
/** A column's name travels with its value: read aloud always, shown once the columns stack. */
const sideCell = (cls: string, label: string, content: string) => `<span class="${cls}"><span class="lbl">${label} </span>${content}</span>`;

/** One row of the comparison: name, actual, expected, and under them whatever qualifies it. `at` is said only when it is news. */
function issueRow(i: Row, o: { label: string; at: string; shared: string | undefined; key: string; id: string }): string {
  const c = compared(i, o);
  const cells =
    kindCell(i) +
    `<span class="name" title="${html(pathLabel(i))}">${gotoLink(ownLoc(i), pathHtml(o.label), "goto", "Go to the code", pathLabel(i))}${o.at}</span>` +
    sideCell("now", "actual", c.actual) +
    sideCell("exp", "expected", c.expected);
  const cls = `r item k-${i.kind}`;
  if (!c.more) return `<li class="${cls}">${cells}</li>`;
  return `<li class="fold" data-k="${html(o.key)}"><div class="${cls}">${cells}</div>${c.more}</li>`;
}

/** Header location(s): one jump button, or one per line when an explanation covers several. */
function whereHtml(sites: { start: number; line: number }[] | undefined, file: string, index: number, line: number): string {
  if (!sites) return `<button type="button" class="jump" data-index="${index}" title="Go to the error" aria-label="Go to the error on line ${line}">line ${line}</button>`;
  return `<span class="sites"><span aria-hidden="true">lines </span>${sites.map((s) => lineButton({ file, start: s.start }, s.line, String(s.line), "goto site")).join(", ")}</span>`;
}

/** What does not explain the error but has to stay within reach: TypeScript's whole message, copying, reporting. */
const detailsHtml = (entries: { line: number; native: string }[], e: Explained, more: { title: string; text: string }[] = []) =>
  `<details><summary>Details</summary>${more.map((x) => `<div class="part">${html(x.title)}</div><pre>${html(x.text)}</pre>`).join("")}<div class="${more.length ? "part" : "lbl"}">TypeScript's message</div><pre>${entries
    .map((x) => `${entries.length > 1 ? `line ${x.line}\n` : ""}${html(x.native)}`)
    .join("\n\n")}</pre>${actions(e)}</details>`;

const titleHtml = (segs: Seg[]) =>
  segs
    .map((x) => {
      if (typeof x === "string") return html(x);
      if ("muted" in x) return `<span class="count">${html(x.muted)}</span>`;
      return gotoLink(x.at, `<code${x.tone ? ' class="t-type"' : ""}>${wbr(x.code)}</code>`, x.tone ? "goto type" : "goto", x.tone ? "Go to definition" : "Go to the code");
    })
    .join("");

/** The things to do with an explanation, after reading it. */
const actions = (e: Explained) =>
  `<span class="acts">${(["copy", "report"] as const)
    .map((act) => `<button type="button" class="act" data-act="${act}" data-file="${html(e.fileName)}" data-start="${e.start}">${act === "copy" ? "Copy report" : "Report a problem"}</button>`)
    .join("")}</span>`;

const card = (o: { active: boolean; index: number; starts: number[]; title: Seg[]; where: string; context: string; body: string; footer: string }) =>
  `<section class="card${o.active ? " active" : ""}" data-index="${o.index}" data-starts="${o.starts.join(" ")}" aria-labelledby="t${o.index}">
<header><div class="title"><h3 class="what" id="t${o.index}" tabindex="-1">${titleHtml(o.title)}</h3>${o.context ? `<div class="context">${o.context}</div>` : ""}</div><div class="where">${o.where}</div></header>
${o.body}
<footer>${o.footer}</footer></section>`;

/** Column names for the eye only: each value carries its own for screen readers. */
const tableHead = (cols: string[], cls = "") => `<div class="r th ${cls}" aria-hidden="true">${cols.map((c) => `<span>${c}</span>`).join("")}</div>`;

function propertyCard(item: PanelItem): string {
  const e = item.explained;
  const { label, declared, props, builtIn } = e.object!;
  const file = declared?.loc.file.split(/[\\/]/).pop();
  const single = e.result.issues.length === 1;
  // The name in the title already leads there.
  const context = declared && !declared.name && !declared.titled ? `declared in ${gotoLink(declared.loc, `${html(file!)}:${declared.line}`, "goto type", "Go to the type")}` : "";
  const real = (i: Issue) => (i.alternatives ?? []).filter((a) => a.basis === "same-name");
  const guessed = (i: Issue) => (i.alternatives ?? []).filter((a) => a.basis !== "same-name");
  // A heading may speak for the whole column only when everything in it is of one kind: checked places, or guesses.
  const all = e.result.issues;
  const column = all.every((i) => real(i).length && !guessed(i).length && !i.onMembers) ? "Exists at" : all.every((i) => guessed(i).length && !real(i).length && !i.onMembers) ? "Did you mean?" : "Where to look";
  const said = single ? "" : column;
  const places = (list: Alternative[]) => {
    const differ = new Set(list.map((a) => a.type)).size > 1; // otherwise the type is one more thing to read that decides nothing
    return list.map((a) => `<span class="place">${gotoLink(a.loc, `<code title="${html(a.type)}">${wbr(a.path)}</code>`, "goto type", `Go to this property: ${a.type}`)}${differ ? ` <span class="dim">${typeCode(a.type)}</span>` : ""}</span>`).join('<span class="dim"> or </span>');
  };
  const found = (i: Issue) => {
    const lead = (basis: Alternative["basis"]) => (said.replace("?", "") === ALTERNATIVE_LEAD[basis] ? "" : `<span class="dim">${ALTERNATIVE_LEAD[basis]} </span>`);
    const [there, maybe] = [real(i), guessed(i)];
    const alternatives =
      (there.length ? `<span class="alt">${lead("same-name")}${places(there)}</span>` : "") + (maybe.length ? `<span class="alt">${lead("similar-name")}${places(maybe)}${said === "Did you mean?" ? "" : `<span class="dim">?</span>`}</span>` : "");
    const m = i.onMembers;
    const members = !m ? "" : m.when ? `<span class="alt"><span class="dim">Exists when </span>${conditionHtml(whenText(m.when))}</span>` : `<span class="alt"><span class="dim">Only on </span>${m.has.map((x) => typeCode(x)).join(", ")}</span><span class="alt dim">not on ${m.lacks.map((x) => typeCode(x)).join(", ")}</span>`;
    const uses = i.uses && i.uses.length > 1 ? `<span class="note">used on ${i.uses.map((u) => lineButton({ file: e.fileName, start: u.start }, u.line, `L${u.line}`, "goto site")).join(" ")}</span>` : "";
    return (alternatives + members || `<span class="dim">no property of that name found</span>`) + uses;
  };
  const rows = e.result.issues
    .map((i) => `<li class="r item prop k-${i.kind}">${kindCell(i)}<span class="name" title="${html(i.path)}">${gotoLink(i.source, `<b>${wbr(i.path)}</b>`, "goto", "Go to where it is used")}</span><span class="found">${found(i)}</span></li>`)
    .join("");
  const list = props
    .map((p) => `<li>${gotoLink(p.loc, `<code>${html(p.name)}${p.optional ? "?" : ""}</code>`, "goto", "Go to this property")} <span class="dim">${typeCode(p.type, p.names)}</span></li>`)
    .join("");
  const has = props.length
    ? `<details class="has" data-k="${html(`${e.fileName}|${label}|props`)}"><summary>${props.length === 1 ? "1 available property" : `${props.length} available properties`}${builtIn ? `, plus ${builtIn} built-in` : ""}</summary><ul>${list}</ul></details>`
    : "";
  const lines = e.sites ? e.sites.map((s) => s.line) : [e.line];
  return card({
    active: item.active,
    index: item.index,
    starts: e.ranges.map((r) => r.start),
    title: summarize(e),
    where: whereHtml(e.sites, e.fileName, item.index, lines[0]!),
    context,
    body:
      (single
        ? `<div class="lone">${found(e.result.issues[0]!)}</div>`
        : `<div class="grid">${tableHead(["", "Property", column], "prop")}<ul class="rows">${rows}</ul></div>`) + has,
    footer: detailsHtml([{ line: e.line, native: e.native }], e, all.flatMap((i) => (i.onMembers?.when ? [{ title: `Has ${i.path}`, text: i.onMembers.has.join("\n") }, { title: `Does not have ${i.path}`, text: i.onMembers.lacks.join("\n") }] : []))),
  });
}

/**
 * Cards that would show exactly the same rows, pointing at the same declarations, are one finding on several lines.
 * Without a declaration in common they are never merged: the same words could then be about unrelated types.
 * (A property the target does not take has no declaration of its own, so it relies on the other rows.)
 */
function sameRowsKey(e: Explained): string | undefined {
  if (e.object) return undefined;
  const at = (l?: Loc) => (l ? `${l.file}@${l.start}` : undefined);
  let anchored = false;
  const rows: unknown[] = [];
  for (const i of e.result.issues) {
    const decl = at(i.target) ?? at(i.union?.decl);
    if (!decl && i.kind !== "unknown-prop") return undefined;
    anchored ||= !!decl;
    rows.push([i.path, i.kind, i.expected, i.actual, contextKey(i), i.lookalikes?.map((x) => x.name), locationOf(i), decl, i.union?.members.map((m) => m.label), i.within?.members.map((m) => m.label)]);
  }
  // The heading is part of what a card says: a wrong `return` never hides under the name of a variable.
  return anchored ? JSON.stringify([e.fileName, plainTitle(summarize(e)), rows, e.overloaded, e.result.truncated, e.result.incomplete]) : undefined;
}

/** What the rows call by name or cut short, written out: nothing the comparison leaves out is out of reach. */
function fullTypes(issues: Row[]): { title: string; text: string }[] {
  const out = new Map<string, string>();
  for (const i of issues) {
    if (i.union?.name && !out.has(i.union.name)) out.set(i.union.name, wrapList((i.members ?? []).filter((m) => m.text !== i.union!.name).map((m) => m.text)).join("\n") || i.union.members.map((m) => m.label).join(", "));
    if (i.within && i.when) {
      const title = plainContext(conditionOf(i)!);
      out.set(title, [...new Set([...(out.get(title)?.split("\n") ?? []), ...i.within.members.map((m) => m.label)])].join("\n"));
    }
    if (i.lacking) out.set(`Missing from ${i.actual ?? "the value"}`, wrapList(i.lacking).join("\n"));
  }
  return [...out].map(([title, text]) => ({ title, text }));
}

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
/**
 * How wide the three columns want to be, in characters, from the longest thing in each. One answer for the whole panel, so
 * columns line up from card to card; the stylesheet scales it down together when there is less room.
 */
function columnWidths(items: PanelItem[]): { name: number; actual: number; expected: number } {
  let [name, actual, expected] = [0, 0, 0];
  for (const { explained: e } of items) {
    for (const i of combined(e.result.issues)) {
      name = Math.max(name, pathLabel(i).length + 6); // and its line number
      if (e.object) continue;
      const value = sides(i);
      actual = Math.max(actual, plainParts(value.actual).length);
      expected = Math.max(expected, plainParts(value.expected).length);
    }
  }
  return { name: clamp(name, 28, 72), actual: clamp(actual, 30, 56), expected: clamp(expected, 34, 64) };
}
/** Width of a character in the code font, a little over so a line that fits is not wrapped. */
const CHAR = 7.4;

function compareCard(group: PanelItem[], uid: () => string): string {
  const item = group[0]!;
  const { explained: e, index, lineAt } = item;
  const issues = combined(e.result.issues);
  const others = group.map((g) => combined(g.explained.result.issues));
  const single = issues.length === 1 && !e.result.truncated;
  const context = sharedContext(issues); // the same condition on every row is said once
  const shared = context && plainContext(context);
  const lineOfIssue = (i: Issue) => {
    const loc = mineLoc(i); // never the line of a declaration: "L12" always means the reader's code
    return loc && lineAt && loc.file === e.fileName ? lineAt(loc) : undefined;
  };
  const sites = group.flatMap((g) => g.explained.sites ?? [{ start: g.explained.start, line: g.explained.line }]).sort((a, b) => a.line - b.line);
  const many = sites.length > 1;
  // In a merged card a row name can only jump to one place, so each error keeps its own link to the offending line.
  const elsewhere = (k: number) => {
    if (group.length < 2) return "";
    const links = new Map<number, string>();
    group.forEach((g, n) => {
      const other = others[n]![k]!;
      const loc = mineLoc(other);
      const line = loc && lineAt && loc.file === e.fileName ? lineAt(loc) : undefined;
      if (loc && line !== undefined && line !== g.explained.line) links.set(line, lineButton(loc, line, `L${line}`, "goto rl"));
    });
    return [...links].sort((a, b) => a[0] - b[0]).map((l) => l[1]).join("");
  };

  const seen = new Map<string, number>();
  const rl = (loc: Loc, line: number) => lineButton(loc, line, `L${line}`, "goto rl");
  /** A row's own line, unless the card or the group it is in already says it. */
  const place = (i: Row, known: number | undefined) => {
    const line = lineOfIssue(i);
    if (many) return (single && line !== undefined && !sites.some((s) => s.line === line) ? rl(mineLoc(i)!, line) : "") + elsewhere(issues.indexOf(i));
    const loc = ownLoc(i);
    // One row in another file: which one, since no line of this file can be given.
    if (single && loc && loc.file !== e.fileName) return gotoLink(loc, html(loc.file.split(/[\\/]/).pop()!), "goto rl", "Go to the code");
    return line === undefined || line === (known ?? e.line) ? "" : rl(mineLoc(i)!, line);
  };
  const row = (i: Row, label: string, known?: number) => {
    // Stable across edits elsewhere in the file, so a list someone opened stays open.
    const base = `${e.fileName}|${e.rootLabel ?? ""}|${displayPath(i)}|${i.kind}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return issueRow(i, { label, shared, at: place(i, known), key: `${base}|${n}`, id: uid() });
  };
  // One problem or twenty: the same columns, in the same places.
  const body = `<div class="grid">${tableHead(["", "Property", "Actual", "Expected"])}<ul class="rows">${clusters(issues)
    .map((c) => {
      // The heading of a single problem already names the function it is in.
      const lone = (i: Row) => (single && functionOf(displayPath(i)) ? labelWithin({ ...c, parent: functionOf(displayPath(i))! }, i) : pathLabel(i));
      if (!c.parent || c.items.length < 2) return c.items.map((i) => row(i, clipPath(lone(i), 120))).join("");
      const lines = new Set(c.items.map(lineOfIssue));
      const line = !many && lines.size === 1 ? [...lines][0] : undefined; // all on one line: the heading says which, once
      const rows = c.items.map((i) => row(i, labelWithin(c, i), line)).join("");
      const inLine = c.items.find((i) => lineOfIssue(i) === line);
      const at = line !== undefined && line !== e.line && inLine ? rl(mineLoc(inLine)!, line) : "";
      const name = readable(c.parent);
      return `<li><details class="group" open data-k="${html(`${e.fileName}|${e.rootLabel ?? ""}|group|${c.parent}`)}"><summary class="gh" title="${html(name)}"><span class="name">${gotoLink(stopAt(c.items, c.parent), pathHtml(collapseRuns(name)), "goto", "Go to the code")}</span>${at}</summary><ul class="rows">${rows}</ul></details></li>`;
    })
    .join("")}</ul></div>`;

  // Under the title: where in the code, then whatever applies to every row. The count and the name are in the title.
  const where = ({ explained: x, codeLine: text }: PanelItem) =>
    x.subject?.code ?? (x.subject && x.subject.kind !== "variable" ? plainTitle(x.subject.title) : undefined) ?? (x.rootLabel && shortRoot(x.rootLabel)) ?? text.trim().replace(/[;,{(]+$/, "").trim();
  let roots = new Set(group.map(where));
  // Several calls share one card: what they hand the value to still places it.
  if (roots.size > 1 && group.every((g) => g.explained.subject)) roots = new Set(group.map((g) => plainTitle(g.explained.subject!.title)));
  const root = roots.size === 1 ? [...roots][0]! : "";
  // Said once: not again under a heading that already says it.
  const heading = plainTitle(summarize(e)).toLowerCase();
  // A variable that is itself the mismatch: the heading names it and "Expected" already shows its type.
  const restated = single && issues[0]!.path === "" && !!e.rootLabel && root === shortRoot(e.rootLabel);
  const titled = restated || heading.includes(root.toLowerCase()) || (!single && identity(e).length > 0 && !e.subject?.code);
  const under = [
    root && !titled ? `<code title="${html(root)}">${html(midClip(root, 90))}</code>` : "",
    context ? contextHtml(context) : "",
    e.overloaded ? "Overloaded call: compared with one overload" : "",
    e.result.incomplete ? "Too large to analyse fully: some mismatches may be missing" : "",
  ].filter(Boolean).join(" · ");

  const signature = e.rootLabel && shortRoot(e.rootLabel) !== e.rootLabel ? e.rootLabel : undefined;
  return card({
    active: group.some((g) => g.active),
    index,
    starts: group.flatMap((g) => g.explained.ranges.map((r) => r.start)),
    title: summarize(e),
    where: whereHtml(many ? sites : undefined, e.fileName, index, e.line),
    context: under,
    body,
    footer: detailsHtml(group.map((g) => ({ line: g.explained.line, native: g.explained.native })), e, [...(signature ? [{ title: "Declared as", text: signature }] : []), ...fullTypes(issues)]),
  });
}

const CSS = `
:root{--bg:var(--vscode-panel-background,#1e1e1e);--fg:var(--vscode-foreground,#ccc);--code:var(--vscode-editor-foreground,#d4d4d4);--dim:var(--vscode-descriptionForeground,#8b8b8b);--line:var(--vscode-contrastBorder,var(--vscode-widget-border,var(--vscode-panel-border,#383838)));--hair:color-mix(in srgb,var(--line) 55%,transparent);--card:var(--vscode-editor-background,#1f1f1f);--link:var(--vscode-textLink-foreground,#4daafc);--err:var(--vscode-editorError-foreground,#f14c4c);--warn:var(--vscode-editorWarning-foreground,#cca700);--info:var(--vscode-editorInfo-foreground,#3794ff);--mono:var(--vscode-editor-font-family,Menlo,Consolas,monospace)}
body{background:var(--bg);color:var(--fg);font:13px/1.5 var(--vscode-font-family,system-ui,sans-serif);margin:0;padding:6px 14px 12px}
h2{font-size:11px;font-weight:400;color:var(--dim);margin:0 0 6px}
[role=link]{cursor:pointer}
button{background:none;border:0;padding:0;margin:0;font:inherit;letter-spacing:inherit;color:inherit;text-align:left;cursor:pointer}
button:focus-visible,[role=link]:focus-visible,summary:focus-visible,.what:focus-visible{outline:1px solid var(--vscode-focusBorder,#007fd4);outline-offset:1px;border-radius:2px}
.what:focus{outline:none}.what:focus-visible{outline:1px solid var(--vscode-focusBorder,#007fd4)}
summary{cursor:pointer;list-style:none}summary::-webkit-details-marker{display:none}
ul.rows{list-style:none;margin:0;padding:0}
code{font-family:var(--mono);font-size:12px;color:var(--code);background:none;padding:0;overflow-wrap:anywhere}
.card{container-type:inline-size;border-top:1px solid var(--line);border-left:2px solid transparent;padding-bottom:4px;margin-bottom:14px;max-width:var(--w,920px)}
.card.active{border-left-color:var(--vscode-focusBorder,#007fd4)}
.card.flash{animation:flash 1.2s ease-out}@keyframes flash{from{background:color-mix(in srgb,var(--link) 22%,transparent)}}
header{display:flex;gap:16px;align-items:baseline;padding:8px 12px 7px}
.title{flex:1;min-width:0}
.what{font-size:13px;font-weight:600;line-height:18px;margin:0;width:fit-content;max-width:100%;overflow-wrap:anywhere}
.what code{font-size:12.5px;font-weight:600}
.what .count{color:var(--dim);font-weight:400}.t-type,.type .t-type{color:var(--vscode-symbolIcon-interfaceForeground,var(--code))}.t-kw{color:var(--vscode-debugTokenExpression-type,var(--code))}
.bad{background:color-mix(in srgb,var(--err) 14%,transparent);border-radius:2px;text-decoration:underline wavy var(--err);text-decoration-thickness:1px;text-underline-offset:3px;-webkit-box-decoration-break:clone;box-decoration-break:clone}
.context{margin-top:1px;color:var(--dim);font-size:11px;line-height:16px;overflow-wrap:anywhere}.context code{font-size:11px;color:var(--dim)}
.where{font-size:11px;line-height:18px;color:var(--dim);white-space:nowrap;text-align:right}.sites{white-space:normal}.jump,.site{color:var(--link)}
.r{display:grid;grid-template-columns:16px minmax(0,var(--n,28fr)) minmax(0,var(--a,30fr)) minmax(0,var(--e,34fr));column-gap:16px;align-items:start;padding:3px 12px;line-height:18px}
.r.prop{grid-template-columns:16px minmax(0,var(--n,28fr)) minmax(0,var(--rest,64fr))}
.lone{padding:1px 12px 3px}
.item,.fold{border-top:1px solid var(--hair)}.fold>.item{border-top:0}.grid>.rows>li:first-child,.grid>.rows>li:first-child>.group>.gh{border-top:0}
.item:hover{background:color-mix(in srgb,var(--vscode-list-hoverBackground,#2a2d2e) 55%,transparent)}
.th{color:var(--dim);line-height:16px;padding-top:3px;padding-bottom:2px;border-bottom:1px solid var(--hair)}.th>span{font-size:11px}
.k{align-self:start;display:flex;align-items:center;height:18px;color:var(--err)}
.k-missing .k{color:var(--info)}.k-maybe-undefined .k,.k-unknown-prop .k,.k-rename .k{color:var(--warn)}
.absent{color:var(--fg)}.note .type code{font-size:11px;color:var(--dim)}
.sr,.lbl{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.name{font-family:var(--mono);font-size:12px;color:var(--code);min-width:0;overflow-wrap:anywhere}.name b{font-weight:600}.nw,.t-str,.bad{display:inline-block;max-width:100%;vertical-align:top}.bad .t-str,.nw .t-str{display:inline}
.now,.exp,.found{min-width:0;overflow-wrap:anywhere;font-size:12px}
.type:hover code{color:var(--link)}
.pre,.dim,.note,.rl{color:var(--dim)}.note{display:block;font-size:11px;line-height:16px}.rl{font-size:11px;margin-left:8px;white-space:nowrap}
.alt{display:block}
.gh{display:flex;gap:8px;align-items:center;padding:3px 12px;line-height:18px;border-top:1px solid var(--hair);font-family:var(--mono);font-size:12px}
.gh::before{content:"";width:5px;height:5px;margin:0 5px 0 4px;border:solid var(--dim);border-width:0 1px 1px 0;transform:rotate(-45deg);flex:none}
.group[open]>.gh::before{transform:rotate(45deg)}
.gh .name b{font-weight:400}.gh{background:color-mix(in srgb,var(--fg) 4%,transparent)}
.group .rows{position:relative}.group .rows::before{content:"";position:absolute;left:5px;top:0;bottom:0;width:1px;background:var(--line)}
.group .item .name,.group .fold .name{padding-left:14px}
.chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:3px}
.chip{display:inline-block;border:1px solid var(--vscode-contrastBorder,transparent);background:color-mix(in srgb,var(--fg) 8%,transparent);border-radius:3px;padding:0 5px;line-height:17px;font-size:11px}
.toggle{display:block;color:var(--link);font-size:11px;line-height:16px}.toggle::after{content:" ▸"}.fold.open .toggle::after{content:" ▾"}
.all{padding:2px 12px 8px 44px}
.goto:hover,.jump:hover,.toggle:hover{text-decoration:underline;text-underline-offset:2px}.goto:hover .t-type,.goto:hover .t-kw,.goto:hover .t-str{color:var(--link)}.goto:hover code,.goto:hover b{color:var(--link)}
.t-str{color:var(--vscode-debugTokenExpression-string,#ce9178)}.t-num{color:var(--vscode-debugTokenExpression-number,#b5cea8)}.t-bool{color:var(--vscode-debugTokenExpression-boolean,#4e94ce)}.t-nil{color:var(--warn)}
.alt .goto code{color:var(--link)}
.has{padding:2px 12px}.has summary{color:var(--dim);font-size:11px}.has summary::before{content:"▸ "}.has[open] summary::before{content:"▾ "}
.has ul{list-style:none;margin:4px 0 2px;padding:0;columns:260px;column-gap:18px}.has li{break-inside:avoid;overflow-wrap:anywhere}
footer{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:baseline;padding:2px 12px 4px;color:var(--dim);font-size:11px}.acts{display:flex;gap:12px;margin:4px 0}footer .part{margin-top:6px}footer pre{max-height:240px;overflow:auto}.act:hover{color:var(--fg);text-decoration:underline}
footer details[open]{flex-basis:100%}footer summary:hover{color:var(--fg)}footer summary::before{content:"▸ "}footer [open] summary::before{content:"▾ "}
pre{white-space:pre-wrap;overflow-wrap:anywhere;color:var(--dim);margin:4px 0 0;font-family:var(--mono);font-size:11px}
.empty{color:var(--dim);padding:16px 4px}
.example{background:var(--vscode-button-background,#0e639c);color:var(--vscode-button-foreground,#fff);border-radius:2px;padding:4px 12px}
.stale-note{display:none;position:sticky;top:6px;z-index:2;float:right;font-size:11px;padding:1px 8px;border-radius:8px;background:var(--vscode-badge-background,#4d4d4d);color:var(--vscode-badge-foreground,#fff)}
body.stale .stale-note{display:block}body.stale .card{opacity:.45;pointer-events:none}
body.vscode-high-contrast .item,body.vscode-high-contrast-light .item{border-top-color:var(--line)}
@container (max-width:560px){
  .th{display:none}.t-str,.bad{display:inline}
  .r,.r.prop{grid-template-columns:16px minmax(0,1fr)}
  .r .k{grid-column:1;grid-row:1}.name{grid-column:2}
  .now,.exp,.found{grid-column:2}
  .now,.exp{padding-left:64px}
  .r .lbl{position:static;display:inline-block;width:64px;margin-left:-64px;height:auto;overflow:visible;clip-path:none;color:var(--dim);font-size:11px}
  .r+.all{padding-left:36px}
  header{flex-wrap:wrap;gap:2px 12px}.title{flex-basis:100%}
}
@container (max-width:380px){
  .now .chips,.now .toggle,.exp .chips,.exp .toggle{margin-left:-64px}
  .r{column-gap:8px;padding-left:10px;padding-right:10px}.r+.all{padding-left:34px}
}`;

/** Body of the panel webview. Uses VS Code theme variables, with dark fallbacks for standalone previews. */
export function panelHtml(items: PanelItem[], fileLabel: string, note = "No type errors in"): string {
  const groups: PanelItem[][] = [];
  const byKey = new Map<string, PanelItem[]>();
  for (const item of items) {
    const key = sameRowsKey(item.explained);
    const same = key === undefined ? undefined : byKey.get(key);
    if (same) {
      same.push(item);
      continue;
    }
    const group = [item];
    if (key !== undefined) byKey.set(key, group);
    groups.push(group);
  }
  let ids = 0;
  const uid = () => `m${ids++}`;
  const cards = groups.map((g) => (g[0]!.explained.object ? propertyCard(g[0]!) : compareCard(g, uid))).join("\n");
  const w = columnWidths(items);
  const empty = `<p class="empty">${html(note)} <b>${html(fileLabel)}</b></p><p><button type="button" class="example">Try an example</button></p>`;
  return `<style>${CSS}</style>
<div class="stale-note" role="status">Re-checking…</div>
<h2>${html(fileLabel)}</h2>
${items.length ? `<div class="cards" style="--n:${w.name}fr;--a:${w.actual}fr;--e:${w.expected}fr;--rest:${w.actual + w.expected}fr;--w:${Math.round((w.name + w.actual + w.expected) * CHAR + 100)}px">
${cards}
</div>` : empty}`;
}
