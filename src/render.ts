import type { DiagnosticRange, Explained } from "./explain.ts";
import { functionOf, readable, splitLabel, steps } from "./path.ts";
import { join, type Alternative, type Issue, type Loc, type UnionGroup } from "./diff.ts";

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
  const a = i.actual ?? "";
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
  rename: "Did you mean",
  "no-property": "Doesn't exist",
};
/** Lower-case wording for the end-of-line hint. */
const KIND_INLINE: Record<Issue["kind"], string> = {
  missing: "missing",
  "wrong-type": "wrong type",
  "maybe-undefined": "may be undefined",
  "unknown-prop": "not expected",
  rename: "likely typo",
  "no-property": "not found",
};

export function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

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

/** "all 27", "both", "2 of 5": how much of a union a grouped row stands for. */
const unionCount = (u: UnionGroup) => (u.members.length !== u.size ? `${u.members.length} of ${u.size}` : u.size === 2 ? "both" : `all ${u.size}`);
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** Where a missing property is instead: a place the checker confirmed, never a guess. */
export const locationOf = (i: Issue): Alternative | undefined => (i.kind === "missing" ? i.alternatives?.[0] : undefined);

/** A row, which may carry a second finding about the same property. */
export type Row = Issue & { also?: string };

/**
 * A value of the wrong type that may also be undefined is one row with both, not two rows that look alike.
 * Only when both are about the same property and the same expected type; counted array elements stay apart.
 */
export function combined(issues: Issue[]): Row[] {
  const absorbed = new Set<Issue>();
  const merged = new Map<Issue, Row>();
  for (const w of issues) {
    if (w.kind !== "wrong-type" || w.input || w.within || /\belements\b/.test(w.note ?? "")) continue;
    const m = issues.find(
      (m) =>
        m.kind === "maybe-undefined" && !m.input && !absorbed.has(m) && m.path === w.path && m.expected === w.expected && !m.union && !m.within &&
        (sameLoc(m.target, w.target) || (!m.target && !w.target)) && !/\belements\b/.test(m.note ?? "") &&
        (!!w.union || (!!w.actual && !!m.actual?.includes(w.actual))),
    );
    if (!m) continue;
    absorbed.add(m);
    // Without a union the full type already shows the undefined; a union row lists members and has to be told.
    merged.set(w, w.union ? { ...w, also: `may also be ${nullishWord(m)}` } : { ...w, actual: m.actual! });
  }
  return issues.filter((i) => !absorbed.has(i)).map((i) => merged.get(i) ?? i);
}

/** One side of a row: plain words, or a type set as code, which may lead to where it is declared. */
export type Part = string | { code: string; at?: Loc };

/**
 * What the reader's code has and what is required of it, for every surface (hover, panel, report).
 * For a value handed to their code the engine's pair is the other way round, and "has" is what the code accepts.
 */
export function sides(i: Issue): { actual: Part[]; expected: Part[] } {
  // The required type links to its declaration when that is somewhere other than the reader's own.
  const at = sameLoc(i.source, i.target) ? undefined : i.input ? i.source : i.target;
  const want = (code: string): Part => ({ code, ...(at ? { at } : {}) });
  const has = (code: string): Part => ({ code });
  const union = i.union ? (i.union.name ?? i.union.type ?? i.union.members.map((m) => m.label).join(" | ")) : undefined;
  if (i.input) {
    if (i.kind === "missing") return { actual: ["requires ", has(i.expected)], expected: ["not passed in"] };
    if (i.kind === "maybe-undefined") return { actual: ["accepts only ", has(i.expected)], expected: ["must also accept ", want(nullishWord(i).replace(" or ", " | "))] };
    if (i.kind === "rename") return { actual: ["reads ", has(i.expected)], expected: ["is passed ", want(i.path.slice(parentPath(i.path).length).replace(/^\./, ""))] };
    if (i.kind === "wrong-type") return { actual: ["accepts ", has(i.expected)], expected: ["must accept ", want(union ?? i.actual ?? "?")] };
  }
  switch (i.kind) {
    case "missing":
      return { actual: ["missing"], expected: [want(i.expected)] };
    case "rename":
      return { actual: ["unknown name"], expected: ["did you mean ", want(i.expected)] };
    case "unknown-prop":
      return { actual: i.actual ? [has(i.actual)] : ["supplied"], expected: i.expected === "{…}" ? ["no such property"] : ["not part of ", has(i.expected)] };
    default:
      return { actual: [has(union ?? i.actual ?? "?")], expected: [want(i.expected)] };
  }
}

export const plainParts = (parts: Part[]) => parts.map((x) => (typeof x === "string" ? x : x.code)).join("");

/** How much of a union fails, or nothing when the type written out already says it. */
export function unionNote(i: Issue): string {
  const u = i.union;
  if (!u) return "";
  const n = u.members.length;
  if (n === 1 && u.size > 1) return `${clip(u.members[0]!.label, 48)} ${loneNote(i)}`;
  if (n !== u.size) return i.input ? `${n} of ${u.size} members not accepted` : `${n} of ${u.size} members incompatible`;
  if (!u.name && n <= OPEN_MEMBERS) return "";
  return i.input ? `none of its ${n} members accepted` : `${unionCount(u)} members incompatible`;
}
const loneNote = (i: Issue) => (i.input ? "is not accepted" : "is incompatible");

export function headline(e: Explained) {
  const { truncated } = e.result;
  const issues = combined(e.result.issues);
  if (e.object) return issues.length === 1 ? "1 property doesn't exist" : `${issues.length} properties don't exist`;
  // One row that is a whole group of union members: the members are the news, not the count of rows.
  const only = issues.length === 1 && !truncated ? issues[0]! : undefined;
  if (only?.union) return capital(unionNote(only) || `${unionCount(only.union)} members incompatible`);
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
  "same-name": "exists at",
  "similar-name": "possible match, not verified:",
  typescript: "TypeScript suggests",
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
  if (i.within) out.push(`in ${unionPhrase(i.within)}:`, ...wrapList(i.within.members.map((m) => m.label)));
  const place = locationOf(i);
  if (place) out.push(`exists at ${place.path}: ${place.type}`);
  if (i.kind === "no-property") {
    for (const a of i.alternatives ?? []) out.push(`${ALTERNATIVE_LEAD[a.basis]} ${a.path}: ${a.type}`);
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

/** Shortens a long dotted path from the front, at segment boundaries: `….channelOverrides.mutedUntil`. */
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

/** The note, unless it only repeats what the row already says (`when "x"` next to a value that is "x"). */
export function noteOf(i: Issue): string | undefined {
  if (!i.note || i.note === `when ${i.actual}`) return undefined;
  return i.note
    .replace(/closest match \(1 of (\d+)\): ([^·]+?)(?= · |$)/, "closest of $1 variants: $2")
    .replace(/extra element, expected (\d+)/, "extra item: the tuple takes $1");
}

/** Said beside the note, never instead of it. */
export function lookalikeText(i: Issue): string | undefined {
  return i.lookalikes ? `you have ${i.lookalikes.map((n) => `"${n}"`).join(", ")} (similar name, different type)` : undefined;
}

/** Keeps both ends of a long name: `organizationDisplayName…LegalDocuments`. */
export function midClip(s: string, max: number): string {
  if (s.length <= max) return s;
  const keep = max - 1;
  const head = Math.ceil(keep * 0.55);
  return `${s.slice(0, head)}…${s.slice(s.length - (keep - head))}`;
}

export const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1) + "…" : s);

const code = (s: string, max = 80) => {
  const t = clipType(s, max);
  return t.includes("`") ? `\`\` ${t} \`\`` : `\`${t}\``;
};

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

/** Actual or expected as markdown: the words plain, the types as code, a linked type going to its declaration. */
const sideMd = (parts: Part[], max = 44) =>
  parts.map((x) => (typeof x === "string" ? mdEsc(x) : x.at ? `[${code(x.code, max)}](${gotoUri(x.at)} "Go to declaration")` : code(x.code, max))).join("");

/** Where this is in the reader's code. For something missing, that is the property it is missing from. */
const mineLoc = (i: Issue) => (i.input ? i.target : i.source) ?? i.parent?.source;
/** The reader's own code first: that is what they came to change. The other side only when there is nothing else. */
const ownLoc = (i: Issue) => mineLoc(i) ?? (i.input ? i.source : i.target);

/** The name of a row, its last part bold and linked. */
function nameMd(i: Issue, label = pathLabel(i)): string {
  const [lead, leaf] = splitLabel(clipPath(label, 40));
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
    (i) => i.kind === "missing" && !own.includes(i) && i.lookalikes && own.some((o) => o.kind === "unknown-prop" && parentPath(o.path) === parentPath(i.path) && i.lookalikes!.includes(leafName(o))),
  );
  return [...own, ...halves];
}

/** A row of the hover, which may stand for several variants of a union that get the same property wrong in different ways. */
type HoverRow = Row & { merged?: number };

/**
 * One row for a property that is wrong in several variants of the same union, whatever each has there: `string | boolean`.
 * Only when the same thing is required of all of them; the panel keeps a row for each.
 */
function acrossVariants(rows: Row[]): HoverRow[] {
  const out: HoverRow[] = [];
  const byKey = new Map<string, number>();
  for (const i of rows) {
    const key = i.variant && i.kind === "wrong-type" && !i.union && !i.also && i.actual !== undefined
      ? JSON.stringify([i.variant.at, i.path, !!i.input, i.expected, i.full?.expected, i.target?.file, i.target?.start])
      : undefined;
    const k = key === undefined ? undefined : byKey.get(key);
    if (k === undefined) {
      if (key !== undefined) byKey.set(key, out.length);
      out.push(i);
      continue;
    }
    const first = out[k]!;
    const actual = [...new Set([...unionMembers(first.actual!), ...unionMembers(i.actual!)])].map((t) => (/=>/.test(t) && !t.startsWith("(") ? `(${t})` : t)).join(" | ");
    const labels = [...new Set([...first.variant!.labels, ...i.variant!.labels])];
    const { note: _one, within: _some, ...rest } = first;
    out[k] = { ...rest, actual, variant: { ...first.variant!, labels }, merged: (first.merged ?? 1) + 1 };
  }
  return out;
}

const sameList = (a: string[], b: string[]) => a.length === b.length && a.every((x, k) => x === b[k]);
/** Index signatures, list elements and type arguments have no name in TypeScript's chain, so they are left out on both sides. */
const namesIn = (path: string) => steps(path).filter((s) => s.kind === "prop" || s.kind === "index").map((s) => (s.text.startsWith('["') ? (JSON.parse(s.text.slice(1, -1)) as string) : s.text));

const leafName = (i: Issue) => namesIn(i.path).at(-1) ?? "";
const partly = (i: Issue) => !!i.union && i.union.members.length < i.union.size;
/** Which variant a row was compared with, whether its tag says so or it is the nearest one. */
const VARIANT_NOTE = /^(?:closest match|matching variant)/;
/** A note that says more than which variant or member a row is about. */
const tellingNote = (i: Issue) => !!i.note && !/^when /.test(i.note) && !VARIANT_NOTE.test(i.note) && !/ properties missing: /.test(i.note);

/** The name an unexpected property was probably meant to have. */
const hinted = (i: Issue) => (i.kind === "rename" ? i.expected : i.kind === "unknown-prop" ? /^did you mean "([^"]+)"/.exec(i.note ?? "")?.[1] : undefined);

/**
 * Whether TypeScript's message is already as easy to read as ours would be: a plain sentence about this very value, or about
 * these very properties, with nothing to add to it.
 */
function isPlain(rows: HoverRow[], r: DiagnosticRange): boolean {
  const { told } = r;
  if (told.structural) return false;
  return rows.every((i) => {
    if (i.input || i.merged || i.also || i.lookalikes || locationOf(i) || (i.variant && i.variant.labels.length < i.variant.size)) return false;
    if (hinted(i)) return told.suggests;
    if (tellingNote(i)) return false;
    if (i.kind === "missing") return told.missing.includes(leafName(i));
    if (i.kind === "unknown-prop") return told.excess === leafName(i);
    return rows.length === 1 && samePlace(i.path, r.path ?? "", true);
  });
}

/** What else has to be known about a row: which variants, how many elements, a similar name. */
function qualifiers(i: HoverRow, shared: string | undefined): string[] {
  const own = noteOf(i);
  const v = i.variant;
  return [
    ...(v && v.labels.length < v.size && !own ? [`in ${v.labels.length} of ${v.size} variants`] : []),
    ...(!v && i.within ? [`in ${unionPhrase(i.within)}`] : []),
    ...(own && own !== shared ? [own] : []),
    ...(i.also ? [i.also] : []),
    ...(i.lookalikes ? [lookalikeText(i)!] : []),
  ].map(mdEsc);
}

const after = (notes: string[]) => (notes.length ? ` ${dim(`· ${notes.join(" · ")}`)}` : "");

/** One sentence that says more than a comparison would, when there is one: where it is, what it is called, what it was meant to be. */
function hoverFact(rows: HoverRow[], r: DiagnosticRange): string | undefined {
  const first = rows[0]!;
  const place = locationOf(first);
  const notes = qualifiers(first, undefined);
  const alike = (i: HoverRow) => i.kind === "missing" && !i.input && !i.lookalikes && locationOf(i) && parentPath(i.path) === parentPath(first.path) && qualifiers(i, undefined).join() === notes.join();
  if (place && rows.every((i) => alike(i) && parentPath(locationOf(i)!.path) === parentPath(place.path))) {
    const link = (i: HoverRow, text: string) => linked(text, locationOf(i)!.loc, "Go to this property");
    if (rows.length === 1) return `${nameMd(first)} exists at ${link(first, code(place.path, 72))}${after(notes)}`;
    const lead = parentPath(displayPath(first));
    return `${lead ? dim(mdEsc(`${readable(lead)}: `)) : ""}${nameList(rows.map((i) => link(i, `**${mdEsc(splitLabel(pathLabel(i))[1])}**`)))} exist under ${code(parentPath(place.path), 72)}${after(notes)}`;
  }
  // The rest is about the one thing under the squiggle, next to a sentence that already names it.
  if (rows.length > 1 || r.told.structural || first.input || !samePlace(first.path, r.path ?? "", true)) return undefined;
  const meant = hinted(first);
  if (meant) return r.told.suggests ? undefined : `Did you mean ${linked(code(meant), first.kind === "rename" ? first.target : undefined, "Go to declaration")}?`;
  const u = first.union;
  if (!u) return undefined;
  if (partly(first)) return u.members.length > 1 ? `Incompatible members: ${code(u.members.map((m) => m.label).join(" | "), 100)}${after(notes)}` : undefined;
  // TypeScript widened the value to `string`. Its real type is the type of one property of the object that is wanted.
  if (u.name && u.fits && r.told.source !== u.name) return `${linked(code(u.name), u.decl, "Go to the union")} matches the expected ${code(u.fits)} property${after(notes)}`;
  return undefined;
}

/** How much of a union fails, by name while the names are few. */
function unionText(i: Issue): string {
  const u = i.union;
  if (!u || !partly(i) || u.members.length === 1) return unionNote(i);
  const names = u.members.map((m) => m.label).join(" | ");
  return names.length <= 48 ? `${names} ${i.input ? "are not accepted" : "are incompatible"}` : unionNote(i);
}

/** Actual and expected as cells. Types that look the same once shortened are written out as far as it takes. */
function cells(i: HoverRow, shared: string | undefined): [string, string] {
  const { actual, expected } = sides(i);
  let [has, needs] = [sideMd(opened(i.union?.name && !i.input ? [{ code: i.union.name, ...(i.union.decl ? { at: i.union.decl } : {}) }] : actual)), sideMd(opened(expected))];
  const same = clipType(plainParts(actual), 44) === clipType(plainParts(expected), 44) || plainParts(actual) === "{…}";
  if (same && !i.input && i.full && i.full.actual !== i.full.expected) {
    const max = [44, 100, 400].find((n) => clipType(i.full!.actual, n) !== clipType(i.full!.expected, n)) ?? 100;
    const at = expected.find((x) => typeof x !== "string")?.at;
    [has, needs] = [code(i.full.actual, max), sideMd([{ code: i.full.expected, ...(at ? { at } : {}) }], max)];
  }
  const place = locationOf(i);
  const some = unionText(i);
  const notes = [...(place ? [`Exists at ${linked(code(place.path, 56), place.loc, "Go to this property")}`] : []), ...(some ? [mdEsc(some)] : []), ...qualifiers(i, shared)];
  const note = notes.length ? `<br>${dim(notes.join(" · "))}` : "";
  // A note goes with the side it is about: the union is on the accepting side only when the value comes in.
  return i.input ? [has, needs + note] : [has + note, needs];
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
function primaryFirst(rows: HoverRow[], r: DiagnosticRange): HoverRow[] {
  const base = namesIn(r.path ?? "");
  const at = rows.findIndex((i) => {
    const path = namesIn(i.path);
    return i.kind === "missing" ? r.told.missing.includes(path.at(-1)!) && sameList([...base, ...r.told.names, path.at(-1)!], path) : r.told.names.length > 0 && sameList([...base, ...r.told.names], path);
  });
  return at < MAX_HOVER_ROWS ? rows : [rows[at]!, ...rows.slice(0, at), ...rows.slice(at + 1)];
}

const cell = (s: string) => s.replace(/\|/g, "\\|").replace(/\s*\n\s*/g, " ");

/** The panel's comparison, for the error under the cursor: the first rows, and how many there are. */
function hoverTable(e: Explained, all: HoverRow[], r: DiagnosticRange, shared: string | undefined): { lines: string[]; more: string } {
  const rows = primaryFirst(all, r);
  const shown = rows.slice(0, MAX_HOVER_ROWS);
  // A row that stands for several variants counts for each, as in the panel.
  const count = (list: HoverRow[]) => list.reduce((n, i) => n + (i.merged ?? 1), 0);
  const rest = count(rows) - count(shown);
  const { truncated } = e.result;
  const parent = commonPath(rows);
  const total = `${count(rows)}${truncated ? "+" : ""} mismatches`;
  const above = [...(parent ? [mdEsc(clipPath(readable(parent), 56))] : []), ...(parent || rest || truncated ? [total] : [])];
  return {
    lines: [
      ...(above.length ? [dim(above.join(" · ")), ""] : []),
      `| | ${dim("Property")} | ${dim("Actual")} | ${dim("Expected")} |`,
      "|:-|:-|:-|:-|",
      ...shown.map((i) => `| ${[glyph(i.kind), nameMd(i, parent ? readable(displayPath(i).slice(parent.length)) : undefined), ...cells(i, shared)].map(cell).join(" | ")} |`),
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
  if (i.onMembers?.when) out.push(`${code(i.path)} exists when ${code(i.onMembers.when, 100)}`);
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
  const rows = withoutKnownVariant(acrossVariants(inDiagnostic(e, range)));
  if (!rows.length) return undefined;
  // The nearest variant is a guess, so it is said, but once.
  const guesses = new Set(rows.map((i) => (/^closest match/.test(i.note ?? "") ? noteOf(i)! : "")));
  const shared = rows.length > 1 && guesses.size === 1 ? [...guesses][0] || undefined : undefined;
  const notices = [
    ...(shared ? [dim(mdEsc(capital(shared)))] : []),
    ...(e.overloaded ? [dim("Overloaded call: compared with one overload.")] : []),
    ...(e.result.incomplete ? ["$(warning) Too large to analyse fully: some mismatches may be missing."] : []),
  ];
  const fact = hoverFact(rows, range);
  if (fact) return inOneLine([fact, ...notices], openLink(e));
  if (isPlain(rows, range)) return undefined;
  const { lines, more } = hoverTable(e, rows, range, shared);
  return [...lines, "", [...notices, [more, openLink(e)].filter(Boolean).join(" &ensp; ")].join("  \n")].join("\n");
}

/** The variant its own tag names is the one the reader wrote: said only where two rows are told apart by it. */
const withoutKnownVariant = (rows: HoverRow[]): HoverRow[] =>
  rows.map((i) => {
    if (!i.note?.startsWith("matching variant") || rows.some((x) => x !== i && x.path === i.path)) return i;
    const { note, ...rest } = i;
    const left = note.replace(/^matching variant: .*?(?: · |$)/, "");
    return left ? { ...rest, note: left } : rest;
  });

const inOneLine = (lines: string[], way: string) => (lines.length === 1 ? `${lines[0]} &ensp; ${way}` : [...lines, way].join("  \n"));

/** Short ghost text shown at the end of the error line. */
export function inlineText(e: Explained, max = 2): string {
  const issues = ordered(e.result.issues);
  if (issues.length === 1 && issues[0]!.union) return headline(e);
  const names = issues.map((i) => clipPath(pathLabel(i), 28)).join(", ");
  if (issues.length <= max || e.object) return clip(`${headline(e)}: ${names}`, 110);
  // Many problems: the kinds are what an end-of-line hint can say; the names are in the hover.
  const counts = new Map<string, number>();
  for (const i of issues) counts.set(KIND_INLINE[i.kind], (counts.get(KIND_INLINE[i.kind]) ?? 0) + 1);
  return `${headline(e)}: ${[...counts].map(([k, n]) => `${n} ${k}`).join(", ")}`;
}

// ---------------------------------------------------------------- titles

/** A piece of a card title: plain words, words that step back, or a name or type set as code. A type can lead to its declaration. */
export type Seg = string | { muted: string } | { code: string; tone?: "type"; at?: Loc };

const nameSeg = (i: Issue): Seg => ({ code: clipPath(pathLabel(i), 48) });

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
      return [name, " isn't expected"];
    case "rename":
      return [name, " looks misspelled"];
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
  return e.rootSegs && shortRoot(e.rootLabel) === e.rootLabel ? clipSegs(e.rootSegs, 72) : [{ code: clip(shortRoot(e.rootLabel), 72) }];
}

/** A card's heading: the one problem in words, or what was compared and how much of it is wrong. */
export function summarize(e: Explained): Seg[] {
  const many = (n: number, what: string, who: Seg[]): Seg[] => (who.length ? [...who, { muted: ` · ${n} ${what}` }] : [`${n} ${what}`]);
  if (e.object) {
    const issues = e.result.issues;
    const { declared, label } = e.object;
    const type: Seg = declared?.name ? { code: clip(declared.name, 60), tone: "type", at: declared.loc } : { code: clip(label, 60) };
    const inside = !!e.object.declared?.inside;
    if (issues.length === 1) return [{ code: issues[0]!.path }, inside ? " doesn't exist on an object in " : " doesn't exist on ", type];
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

const TYPE_TOKEN = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\b(?:undefined|null|true|false)\b|(?<![\w$])-?\d+(?:\.\d+)?\b/g;
/** Type text with restrained theme colors: only literal values, and undefined/null in the warning color. */
function typeHtml(t: string): string {
  let out = "";
  let last = 0;
  for (const m of t.matchAll(TYPE_TOKEN)) {
    const tok = m[0];
    const cls = /^["'`]/.test(tok) ? "t-str" : /^-?\d/.test(tok) ? "t-num" : tok === "undefined" || tok === "null" ? "t-nil" : "t-bool";
    out += html(t.slice(last, m.index)) + `<span class="${cls}">${html(tok)}</span>`;
    last = m.index! + tok.length;
  }
  return out + html(t.slice(last));
}
const typeCode = (t: string) => `<code>${typeHtml(t)}</code>`;

/** Lets a long path wrap at its dots, and a very long name between its words rather than mid-word. */
const wbr = (x: string) =>
  html(x)
    .replace(/([.[›])/g, "<wbr>$1")
    .replace(/[A-Za-z0-9]{24,}/g, (word) => word.replace(/([a-z0-9])([A-Z])/g, "$1<wbr>$2"));
/** Path with its parent part muted and the last segment emphasised; `<wbr>` lets long names wrap. */
function pathHtml(label: string): string {
  const [lead, leaf] = splitLabel(label);
  return `${lead ? `<span class="pre">${wbr(lead)}</span>` : ""}<b>${wbr(leaf)}</b>`;
}

/** `name` is what a screen reader says when the visible text is only a number or a symbol. */
const gotoButton = (loc: Loc | undefined, text: string, cls: string, title: string, name?: string) =>
  loc ? `<button type="button" class="${cls}" data-file="${html(loc.file)}" data-start="${loc.start}" title="${html(title)}"${name ? ` aria-label="${html(name)}"` : ""}>${text}</button>` : text;

const lineButton = (loc: Loc, line: number, text: string, cls: string) => gotoButton(loc, text, cls, `Go to line ${line}`, `Go to line ${line}`);

/** Member lists longer than this stay behind their count even when only some members fail. */
const OPEN_MEMBERS = 8;
/** A type written out past this is cut in the row and given in full behind the same control as the members. */
const LONG_TYPE = 80;

const chip = (m: UnionGroup["members"][number]) => gotoButton(m.loc, `<code class="chip"${m.short ? ` title="${html(m.label)}"` : ""}>${typeHtml(m.short ?? m.label)}</code>`, "goto", "Go to this member");
const chips = (list: UnionGroup["members"]) => `<span class="chips">${list.map(chip).join(" ")}</span>`;

/** A type that is also the way to its declaration: underlined, rather than an arrow beside it. */
const typeLink = (text: string, at: Loc | undefined, title: string) => gotoButton(at, typeCode(text), "goto type", title, `${text}, ${title.charAt(0).toLowerCase()}${title.slice(1)}`);

const sideHtml = (parts: Part[]) =>
  opened(parts).map((x) => (typeof x !== "string" ? typeLink(clipType(x.code, LONG_TYPE), x.at, "Go to declaration") : x === "Missing" ? `<span class="absent">${x}</span>` : `<span class="dim">${html(x)}</span>`)).join("");

interface Compared {
  actual: string;
  expected: string;
  /** Every member of a union, behind a control, when showing them all at once would be a wall. */
  more?: string;
}

/** Actual and expected with everything that qualifies them; unions go beside whichever side they are on. */
function compared(i: Row, o: { shared: string | undefined; id: string }): Compared {
  const value = sides(i);
  let actual = sideHtml(value.actual);
  let expected = sideHtml(value.expected);
  let beside = "";
  let more: string | undefined;
  const behind = (label: string, content: string) => {
    more = `<div class="all" id="${o.id}" hidden>${content}</div>`;
    return `<button type="button" class="toggle" aria-expanded="false" aria-controls="${o.id}">${label}</button>`;
  };
  if (i.union) {
    const u = i.union;
    const whole = u.name ?? u.type ?? u.members.map((m) => m.label).join(" | ");
    const short = u.name ? typeLink(u.name, u.decl, "Go to the union") : typeCode(clipType(whole, LONG_TYPE));
    if (i.input) expected = `<span class="dim">must accept </span>${short}`;
    else actual = short;
    const note = unionNote(i);
    const long = !u.name && whole.length > LONG_TYPE;
    const some = u.members.length !== u.size;
    // Some fail: which ones is the point, so a short list is in view. All fail: the name and the count say it.
    if (long || u.members.length > OPEN_MEMBERS || (!some && note)) beside = behind(html(note || `all ${u.size} members`), `${long ? `<div>${typeCode(whole)}</div>` : ""}${chips(u.members)}`);
    else if (note && u.members.length === 1) beside = `<span class="note">${chip(u.members[0]!)} ${loneNote(i)}</span>`;
    else if (note) beside = `<span class="note">${html(note)}:</span>${chips(u.members)}`;
  }
  if (i.within) {
    const u = i.within;
    const phrase = `in ${unionPhrase(u, (n) => gotoButton(u.decl, `<code>${html(n)}</code>`, "goto", "Go to the union"))}`;
    beside += u.members.length > OPEN_MEMBERS ? behind(phrase.replace(/<[^>]+>/g, ""), chips(u.members)) : `<span class="note">${phrase}</span>${chips(u.members)}`;
  }
  const place = locationOf(i);
  if (place) actual += `<span class="note">Exists at ${typeLink(place.path, place.loc, "Go to this property")}</span>`;
  const notes = [noteOf(i) === o.shared ? undefined : noteOf(i), i.also, lookalikeText(i)].flatMap((t) => (t ? [`<span class="note">${html(t)}</span>`] : [])).join("");
  if (i.input) expected += beside + notes;
  else actual += beside + notes;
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
    `<span class="name" title="${html(pathLabel(i))}">${gotoButton(ownLoc(i), pathHtml(o.label), "goto", "Go to the code", pathLabel(i))}${o.at}</span>` +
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
const detailsHtml = (entries: { line: number; native: string }[], e: Explained, declared?: string) =>
  `<details><summary>Details</summary>${declared ? `<div>Declared as</div><pre>${html(declared)}</pre>` : ""}<div class="${declared ? "said" : "lbl"}">TypeScript's message</div><pre>${entries
    .map((x) => `${entries.length > 1 ? `line ${x.line}\n` : ""}${html(x.native)}`)
    .join("\n\n")}</pre>${actions(e)}</details>`;

const titleHtml = (segs: Seg[]) =>
  segs
    .map((x) => {
      if (typeof x === "string") return html(x);
      if ("muted" in x) return `<span class="count">${html(x.muted)}</span>`;
      return x.tone ? gotoButton(x.at, `<code class="t-type">${wbr(x.code)}</code>`, "goto type", "Go to declaration") : `<code>${wbr(x.code)}</code>`;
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
  const context = declared ? `declared in ${gotoButton(declared.loc, `${html(file!)}:${declared.line}`, "goto type", "Go to the type")}` : "";
  const found = (i: Issue) => {
    const alternatives = (i.alternatives ?? [])
      .map((a) => `<span class="alt ${a.basis}">${html(ALTERNATIVE_LEAD[a.basis])} ${gotoButton(a.loc, `<code>${html(a.path)}</code>`, "goto", "Go to this property")} ${typeCode(a.type)}</span>`)
      .join("");
    const members = i.onMembers ? `<span class="alt">only on ${i.onMembers.has.map(typeCode).join(", ")}</span><span class="alt dim">not on ${i.onMembers.lacks.map(typeCode).join(", ")}</span>` : "";
    const uses = i.uses && i.uses.length > 1 ? `<span class="note">used on ${i.uses.map((u) => lineButton({ file: e.fileName, start: u.start }, u.line, `L${u.line}`, "goto site")).join(" ")}</span>` : "";
    return (alternatives + members || `<span class="dim">no property of that name found</span>`) + uses;
  };
  const rows = e.result.issues
    .map((i) => `<li class="r item prop k-${i.kind}">${kindCell(i)}<span class="name" title="${html(i.path)}">${gotoButton(i.source, `<b>${wbr(i.path)}</b>`, "goto", "Go to where it is used")}</span><span class="found">${found(i)}</span></li>`)
    .join("");
  const list = props
    .map((p) => `<li>${gotoButton(p.loc, `<code>${html(p.name)}${p.optional ? "?" : ""}</code>`, "goto", "Go to this property")} <span class="dim">${typeCode(p.type)}</span></li>`)
    .join("");
  // Open only when it is the one lead there is: with a match to follow, the rest of the type can wait.
  const lead = e.result.issues.some((i) => i.alternatives?.length || i.onMembers);
  const has = props.length
    ? `<details class="has" data-k="${html(`${e.fileName}|${label}|props`)}"${!lead && props.length <= OPEN_MEMBERS ? " open" : ""}><summary>${props.length === 1 ? "1 available property" : `${props.length} available properties`}${builtIn ? `, plus ${builtIn} built-in` : ""}</summary><ul>${list}</ul></details>`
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
        : `<div class="grid">${tableHead(["", "Property", "Where to look"], "prop")}<ul class="rows">${rows}</ul></div>`) + has,
    footer: detailsHtml([{ line: e.line, native: e.native }], e),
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
    rows.push([i.path, i.kind, i.expected, i.actual, i.note, i.lookalikes, locationOf(i), decl, i.union?.members.map((m) => m.label), i.within?.members.map((m) => m.label)]);
  }
  // The heading is part of what a card says: a wrong `return` never hides under the name of a variable.
  return anchored ? JSON.stringify([e.fileName, plainTitle(summarize(e)), rows, e.overloaded, e.result.truncated, e.result.incomplete]) : undefined;
}

function compareCard(group: PanelItem[], uid: () => string): string {
  const item = group[0]!;
  const { explained: e, codeLine, index, lineAt } = item;
  const issues = combined(e.result.issues);
  const others = group.map((g) => combined(g.explained.result.issues));
  const all = new Set(issues.map((i) => noteOf(i) ?? ""));
  const single = issues.length === 1 && !e.result.truncated;
  const shared = !single && all.size === 1 && [...all][0] ? [...all][0]! : undefined; // the same note on every row is said once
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
      const loc = other.source ?? other.parent?.source;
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
    if (single && loc && loc.file !== e.fileName) return gotoButton(loc, html(loc.file.split(/[\\/]/).pop()!), "goto rl", "Go to the code");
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
      if (!c.parent || c.items.length < 2) return c.items.map((i) => row(i, clipPath(lone(i), 56))).join("");
      const lines = new Set(c.items.map(lineOfIssue));
      const line = !many && lines.size === 1 ? [...lines][0] : undefined; // all on one line: the heading says which, once
      const rows = c.items.map((i) => row(i, labelWithin(c, i), line)).join("");
      const at = line !== undefined && line !== e.line ? `<span class="rl">L${line}</span>` : "";
      const name = readable(c.parent);
      return `<li><details class="group" open data-k="${html(`${e.fileName}|${e.rootLabel ?? ""}|group|${c.parent}`)}"><summary class="gh" title="${html(name)}"><span class="pre">${wbr(clipPath(name, 72))}</span>${at}</summary><ul class="rows">${rows}</ul></details></li>`;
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
  const context = [
    root && !titled ? `<code title="${html(root)}">${html(midClip(root, 90))}</code>` : "",
    shared ? html(shared) : "",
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
    context,
    body,
    footer: detailsHtml(group.map((g) => ({ line: g.explained.line, native: g.explained.native })), e, signature),
  });
}

const CSS = `
:root{--bg:var(--vscode-panel-background,#1e1e1e);--fg:var(--vscode-foreground,#ccc);--code:var(--vscode-editor-foreground,#d4d4d4);--dim:var(--vscode-descriptionForeground,#8b8b8b);--line:var(--vscode-contrastBorder,var(--vscode-widget-border,var(--vscode-panel-border,#383838)));--hair:color-mix(in srgb,var(--line) 55%,transparent);--card:var(--vscode-editor-background,#1f1f1f);--link:var(--vscode-textLink-foreground,#4daafc);--err:var(--vscode-editorError-foreground,#f14c4c);--warn:var(--vscode-editorWarning-foreground,#cca700);--info:var(--vscode-editorInfo-foreground,#3794ff);--mono:var(--vscode-editor-font-family,Menlo,Consolas,monospace)}
body{background:var(--bg);color:var(--fg);font:13px/1.5 var(--vscode-font-family,system-ui,sans-serif);margin:0;padding:6px 14px 12px}
h2{font-size:11px;font-weight:400;color:var(--dim);margin:0 0 6px}
button{background:none;border:0;padding:0;margin:0;font:inherit;letter-spacing:inherit;color:inherit;text-align:left;cursor:pointer}
button:focus-visible,summary:focus-visible,.what:focus-visible{outline:1px solid var(--vscode-focusBorder,#007fd4);outline-offset:1px;border-radius:2px}
.what:focus{outline:none}.what:focus-visible{outline:1px solid var(--vscode-focusBorder,#007fd4)}
summary{cursor:pointer;list-style:none}summary::-webkit-details-marker{display:none}
ul.rows{list-style:none;margin:0;padding:0}
code{font-family:var(--mono);font-size:12px;color:var(--code);background:none;padding:0;overflow-wrap:anywhere}
.card{container-type:inline-size;border-top:1px solid var(--line);border-left:2px solid transparent;padding-bottom:2px;margin-bottom:6px;max-width:920px}
.card.active{border-left-color:var(--vscode-focusBorder,#007fd4)}
.card.flash{animation:flash 1.2s ease-out}@keyframes flash{from{background:color-mix(in srgb,var(--link) 22%,transparent)}}
header{display:flex;gap:16px;align-items:baseline;padding:8px 12px 7px}
.title{flex:1;min-width:0}
.what{font-size:13px;font-weight:600;line-height:18px;margin:0;width:fit-content;max-width:100%;overflow-wrap:anywhere}
.what code{font-size:12.5px;font-weight:600}
.what .count{color:var(--dim);font-weight:400}.t-type,.type .t-type{color:var(--vscode-symbolIcon-interfaceForeground,var(--code))}
.context{margin-top:1px;color:var(--dim);font-size:11px;line-height:16px;overflow-wrap:anywhere}.context code{font-size:11px;color:var(--dim)}
.where{font-size:11px;line-height:18px;color:var(--dim);white-space:nowrap;text-align:right}.sites{white-space:normal}.jump,.site{color:var(--link)}
.r{display:grid;grid-template-columns:16px minmax(0,min(28ch,30%)) minmax(0,min(30ch,32%)) minmax(0,1fr);column-gap:16px;align-items:start;padding:3px 12px;line-height:18px}.r button:not(.toggle){vertical-align:top;line-height:inherit}
.r.prop{grid-template-columns:16px minmax(0,28ch) minmax(0,1fr)}
.lone{padding:1px 12px 3px}
.item,.fold{border-top:1px solid var(--hair)}.fold>.item{border-top:0}.rows>li:first-child,.rows>li:first-child>.group>.gh{border-top:0}
.item:hover{background:color-mix(in srgb,var(--vscode-list-hoverBackground,#2a2d2e) 55%,transparent)}
.th{color:var(--dim);line-height:16px;padding-top:3px;padding-bottom:2px;border-bottom:1px solid var(--hair)}.th>span{font-size:11px}
.k{align-self:start;display:flex;align-items:center;height:18px;color:var(--err)}
.k-missing .k{color:var(--info)}.k-maybe-undefined .k,.k-unknown-prop .k,.k-rename .k{color:var(--warn)}
.absent{color:var(--fg)}.note .type code{font-size:11px;color:var(--dim)}
.sr,.lbl{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.name{font-family:var(--mono);font-size:12px;color:var(--code);min-width:0;overflow-wrap:anywhere}.name b{font-weight:600}
.now,.exp,.found{min-width:0;overflow-wrap:anywhere;font-size:12px}
.type code{text-decoration:underline dotted color-mix(in srgb,var(--fg) 45%,transparent);text-underline-offset:3px}.type:hover code{color:var(--link);text-decoration-style:solid}
.pre,.dim,.note,.rl{color:var(--dim)}.note{display:block;font-size:11px;line-height:16px}.rl{font-size:11px;margin-left:8px}
.alt{display:block}
.gh{display:flex;gap:8px;align-items:center;padding:5px 12px 2px;border-top:1px solid var(--hair);font-family:var(--mono);font-size:12px}
.gh::before{content:"";width:5px;height:5px;margin:0 5px 0 4px;border:solid var(--dim);border-width:0 1px 1px 0;transform:rotate(-45deg);flex:none}
.group[open]>.gh::before{transform:rotate(45deg)}
.group .item,.group .fold{border-top:0}.group .item{padding-top:2px;padding-bottom:2px}.group .name{padding-left:14px}
.chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:3px}
.chip{display:inline-block;border:1px solid var(--vscode-contrastBorder,transparent);background:color-mix(in srgb,var(--fg) 8%,transparent);border-radius:3px;padding:0 5px;line-height:17px;font-size:11px}
.toggle{display:block;color:var(--link);font-size:11px;line-height:16px}.toggle::after{content:" ▸"}.fold.open .toggle::after{content:" ▾"}
.all{padding:2px 12px 8px 44px}
.goto:hover,.jump:hover,.toggle:hover{text-decoration:underline;text-underline-offset:2px}.goto:hover code,.goto:hover b{color:var(--link)}
.t-str{color:var(--vscode-debugTokenExpression-string,#ce9178)}.t-num{color:var(--vscode-debugTokenExpression-number,#b5cea8)}.t-bool{color:var(--vscode-debugTokenExpression-boolean,#4e94ce)}.t-nil{color:var(--warn)}
.alt.similar-name,.alt.typescript{color:var(--dim)}.alt .goto code{color:var(--link)}
.has{padding:2px 12px}.has summary{color:var(--dim);font-size:11px}.has summary::before{content:"▸ "}.has[open] summary::before{content:"▾ "}
.has ul{list-style:none;margin:4px 0 2px;padding:0;columns:260px;column-gap:18px}.has li{break-inside:avoid;overflow-wrap:anywhere}
footer{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:baseline;padding:2px 12px 4px;color:var(--dim);font-size:11px}.acts{display:flex;gap:12px;margin:4px 0}footer .said{margin-top:6px}footer pre{max-height:240px;overflow:auto}.act:hover{color:var(--fg);text-decoration:underline}
footer details[open]{flex-basis:100%}footer summary:hover{color:var(--fg)}footer summary::before{content:"▸ "}footer [open] summary::before{content:"▾ "}
pre{white-space:pre-wrap;overflow-wrap:anywhere;color:var(--dim);margin:4px 0 0;font-family:var(--mono);font-size:11px}
.empty{color:var(--dim);padding:16px 4px}
.example{background:var(--vscode-button-background,#0e639c);color:var(--vscode-button-foreground,#fff);border-radius:2px;padding:4px 12px}
.stale-note{display:none;position:sticky;top:6px;z-index:2;float:right;font-size:11px;padding:1px 8px;border-radius:8px;background:var(--vscode-badge-background,#4d4d4d);color:var(--vscode-badge-foreground,#fff)}
body.stale .stale-note{display:block}body.stale .card{opacity:.45;pointer-events:none}
body.vscode-high-contrast .item,body.vscode-high-contrast-light .item{border-top-color:var(--line)}
@container (max-width:560px){
  .th{display:none}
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
  const empty = `<p class="empty">${html(note)} <b>${html(fileLabel)}</b></p><p><button type="button" class="example">Try an example</button></p>`;
  return `<style>${CSS}</style>
<div class="stale-note" role="status">Re-checking…</div>
<h2>${html(fileLabel)}</h2>
${items.length ? cards : empty}`;
}
