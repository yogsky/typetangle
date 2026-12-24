import type { Explained } from "./explain.ts";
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
 * Whether TypeTangle adds anything over TypeScript's own message. One plain difference is just TypeScript's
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

/** `on()` is what calling `on` gives back, which the parentheses alone say quietly. */
export const roleOf = (i: Issue) => (/\(\)$/.test(i.path) && !i.input ? "return value" : "");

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
  /** Shared parent path; empty for top-level properties. */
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
    const key = parentPath(displayPath(i)) || `\0${displayPath(i)}`;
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

const GLYPH: Record<Issue["kind"], { ch: string; color: string }> = {
  "wrong-type": { ch: "$(error)", color: "var(--vscode-editorError-foreground)" },
  missing: { ch: "$(add)", color: "var(--vscode-editorInfo-foreground)" },
  "maybe-undefined": { ch: "$(warning)", color: "var(--vscode-editorWarning-foreground)" },
  "unknown-prop": { ch: "$(remove)", color: "var(--vscode-editorWarning-foreground)" },
  rename: { ch: "$(arrow-swap)", color: "var(--vscode-editorWarning-foreground)" },
  "no-property": { ch: "$(circle-slash)", color: "var(--vscode-editorError-foreground)" },
};

const mdEsc = (t: string) => t.replace(/[\\[\]*_`<>$|]/g, (c) => `&#${c.charCodeAt(0)};`);
const plainNote = (t: string) => t.replace(/[_*]/g, "");
const dim = (s: string) => `<span style="color:var(--vscode-descriptionForeground);">${s}</span>`;
const glyph = (kind: Issue["kind"]) => `<span style="color:${GLYPH[kind].color};">${GLYPH[kind].ch}</span>`;
const linked = (label: string, loc: Loc | undefined, title: string) => (loc ? `[${label}](${gotoUri(loc)} "${title}")` : label);

/** The hover is a preview; the panel is the full comparison. */
const MAX_HOVER_ROWS = 3;

interface Links {
  panel: (text: string, title: string) => string;
  open: string;
}

function linksFor(e: Explained): Links {
  const args = encodeURIComponent(JSON.stringify([e.fileName, e.start]));
  const panel = (text: string, title: string) => `[${text}](command:typetangle.showPanel?${args} "${title}")`;
  // Words, not a bare icon: VS Code gives a markdown link no accessible name from its tooltip.
  return { panel, open: panel("Open comparison", "Every mismatch, with links into the code") };
}

/** The words a side starts with, as the start of a cell. */
const opened = (parts: Part[]) => parts.map((x, k) => (k === 0 && typeof x === "string" ? capital(x) : x));

/** Actual or expected as markdown: the words plain, the types as code, a linked type going to its declaration. */
const sideMd = (parts: Part[], max = 44) =>
  opened(parts).map((x) => (typeof x === "string" ? mdEsc(x) : x.at ? `[${code(x.code, max)}](${gotoUri(x.at)} "Go to declaration")` : code(x.code, max))).join("");

/** The note, lookalike and "in N of M" that qualify a row. */
function qualifiers(i: Row, shared: string | undefined): string[] {
  const own = noteOf(i);
  const place = locationOf(i);
  return [
    ...(place ? [`Exists at ${linked(code(place.path, 56), place.loc, "Go to this property")}`] : []),
    ...[
    ...(i.within ? [`in ${unionPhrase(i.within)}`] : []),
    ...(own && own !== shared ? [own] : []),
    ...(i.also ? [i.also] : []),
    ...(lookalikeText(i) ? [lookalikeText(i)!] : []),
    ].map((t) => plainNote(mdEsc(t))),
  ];
}

/** Where this is in the reader's code. For something missing, that is the property it is missing from. */
const mineLoc = (i: Issue) => (i.input ? i.target : i.source) ?? i.parent?.source;
/** The reader's own code first: that is what they came to change. The other side only when there is nothing else. */
const ownLoc = (i: Issue) => mineLoc(i) ?? (i.input ? i.source : i.target);

function pathLink(i: Issue, max: number): string {
  const label = clipPath(displayPath(i), max);
  const split = /^(.*\.)([^.]+)$/.exec(label);
  const text = `**${mdEsc(split ? split[2]! : label)}**`;
  return (split ? dim(mdEsc(split[1]!)) : "") + linked(text, ownLoc(i), "Go to the code");
}

const cell = (s: string) => s.replace(/\|/g, "\\|");

function tableRow(i: Row, shared: string | undefined): string {
  const { actual, expected } = sides(i);
  const some = unionNote(i);
  const notes = [...(some ? [some] : []), ...qualifiers(i, shared)];
  const note = notes.length ? `<br>${dim(`_${notes.join(" · ")}_`)}` : "";
  const [has, needs] = [sideMd(actual, 30), sideMd(expected, 30)];
  // A note goes beside the side it is about: the union is on the accepting side only when the value comes in.
  return `| ${glyph(i.kind)} | ${[pathLink(i, 38), has + (i.input ? "" : note), needs + (i.input ? note : "")].map(cell).join(" | ")} |`;
}

/** One problem: what it is about and the way in, then actual and expected on their own lines. */
function singleProblem(e: Explained, i: Row, links: Links): string[] {
  const { actual, expected } = sides(i);
  const some = unionNote(i);
  const notes = [...(some ? [some] : []), ...qualifiers(i, undefined)];
  // A whole argument or return value has no path to name it: say which function it belongs to.
  const whole = e.subject && e.subject.kind !== "variable" && i.path === "" ? identity(e).map((x) => (typeof x === "string" ? mdEsc(x) : code(x.code, 56))).join("") : "";
  return [
    `${glyph(i.kind)} ${whole ? linked(`**${whole}**`, ownLoc(i), "Go to the code") : pathLink(i, 56)} &ensp; ${links.open}`,
    `${dim("actual")} ${sideMd(actual, 72)}`,
    `${dim("expected")} ${sideMd(expected, 72)}`,
    ...(notes.length ? [dim(`_${notes.join(" · ")}_`)] : []),
  ];
}

function alternativePhrase(list: Alternative[], subject: string): string[] {
  const link = (a: Alternative) => `${linked(code(a.path), a.loc, "Go to this property")} ${code(a.type, 40)}`;
  const lead = (text: string) => (subject ? `${subject}: ${text}` : capital(text));
  const same = list.filter((a) => a.basis === "same-name");
  const out: string[] = [];
  if (same.length) out.push(`${lead("exists at")} ${same.map(link).join(" or ")}`);
  for (const a of list) {
    if (a.basis === "similar-name") out.push(`${lead("possible match, not verified:")} ${link(a)}`);
    if (a.basis === "typescript") out.push(`${subject ? `${subject}: TypeScript` : "TypeScript"} suggests ${link(a)}`);
  }
  return out;
}

const MAX_HOVER_PROPS = 5;

/** Missing properties: what was asked for and where it might be; the type's own properties only when nothing else helps. */
function propertyHover(e: Explained, links: Links, offset?: number): string {
  const issues = e.result.issues;
  const { label, declared, props, builtIn } = e.object!;
  const focus = offset === undefined ? [] : issues.filter((i) => i.uses?.some((u) => offset >= u.start && offset <= u.start + u.length));
  const rows = focus.length ? focus : issues.slice(0, MAX_HOVER_ROWS);
  const others = issues.filter((i) => !rows.includes(i));
  const names = rows.map((i) => linked(`**${mdEsc(i.path)}**`, i.source, "Go to where it is used"));
  const named = linked(code(declared?.name ?? label, 56), declared?.loc, "Go to the type");
  const type = declared?.inside ? `an object in ${named}` : named;
  const found = rows.flatMap((i) => [
    ...alternativePhrase(i.alternatives ?? [], rows.length > 1 ? `**${mdEsc(i.path)}**` : ""),
    ...(i.onMembers ? [`${rows.length > 1 ? `**${mdEsc(i.path)}** is o` : "O"}nly on ${i.onMembers.has.map((m) => code(m, 40)).join(" · ")}, not on ${i.onMembers.lacks.map((m) => code(m, 40)).join(" · ")}`] : []),
  ]);
  const has = props.slice(0, MAX_HOVER_PROPS).map((p) => linked(code(p.name), p.loc, `Go to ${p.name.replace(/"/g, "")}`));
  const hidden = props.length - has.length;
  return [
    `${glyph("no-property")} ${names.join(", ")} ${rows.length === 1 ? "doesn't" : "don't"} exist on ${type} &ensp; ${links.open}  `,
    ...found.map((f) => `${f}  `),
    ...(others.length ? [`${dim("Also missing:")} ${others.map((i) => code(i.path)).join(" · ")}  `] : []),
    ...(!found.length && has.length ? [`${dim("Available:")} ${has.join(" ")}${hidden ? ` ${links.panel(`+${hidden} more`, "Show every property")}` : ""}${builtIn ? dim(`, plus ${builtIn} built-in`) : ""}`] : []),
  ].join("\n");
}

/** Markdown for the hover (needs supportHtml, supportThemeIcons, and trust for the typetangle commands). */
export function hoverMarkdown(e: Explained, offset?: number): string {
  const links = linksFor(e);
  if (e.object) return propertyHover(e, links, offset);
  const issues = ordered(e.result.issues);
  // Only when TypeScript already split the error into one squiggle per problem does the cursor pick a problem out of the list.
  // A single error is one squiggle: hovering it is about all of it, wherever inside it the cursor happens to be.
  // The problem(s) whose property contains the cursor; the innermost property wins (hovering `port` inside `server` is about `port`).
  const inScope = offset === undefined ? [] : issues.filter((i) => i.scope && offset >= i.scope.start && offset <= i.scope.end);
  const tightest = Math.min(...inScope.map((i) => i.scope!.end - i.scope!.start));
  const byName = offset === undefined ? [] : issues.filter((i) => i.source && i.source.file === e.fileName && offset >= i.source.start && offset <= (i.source.end ?? i.source.start));
  const focus = inScope.length ? inScope.filter((i) => i.scope!.end - i.scope!.start === tightest) : byName;
  const scoped = e.ranges.length > 1 && focus.length > 0 && focus.length < issues.length;

  const sites = sitesPhrase(e);
  const notices = [
    ...(sites ? [dim(capital(sites))] : []),
    ...(e.overloaded ? [dim("_Overloaded call: compared with one overload._")] : []),
    ...(e.result.incomplete ? ["_$(warning) Too large to analyse fully: some mismatches may be missing._"] : []),
  ].flatMap((n) => ["", n]);

  if (scoped) {
    // TypeScript's own message already covers the squiggle under the cursor; what it cannot say is what else is wrong nearby.
    const others = issues.filter((i) => !focus.includes(i));
    const rootName = e.rootLabel?.split(":")[0];
    const listed = others.slice(0, 6).map((i) => linked(code(clipPath(displayPath(i), 28)), ownLoc(i), "Go to the code"));
    return [
      `**${issues.length} mismatch${issues.length === 1 ? "" : "es"}**${rootName ? ` in \`${rootName}\`` : ""} &ensp; ${links.open}`,
      "",
      `Also wrong: ${listed.join(" · ")}${others.length > 6 ? ` · ${links.panel(`+${others.length - 6} more`, "See every mismatch")}` : ""}`,
      ...notices,
    ].join("\n");
  }

  if (issues.length === 1 && !e.result.truncated) return [singleProblem(e, issues[0]!, links).join("  \n"), ...notices].join("\n");

  // A note every row would repeat ("closest of 12 variants: ...") is said once, above the rows.
  const all = new Set(issues.map((i) => noteOf(i) ?? ""));
  const shared = issues.length > 1 && all.size === 1 && [...all][0] ? [...all][0] : undefined;
  // Never leave a lone "+1 more": one extra row costs the same as the line that would announce it.
  const shown = issues.slice(0, issues.length === MAX_HOVER_ROWS + 1 ? issues.length : MAX_HOVER_ROWS);
  const more = issues.length - shown.length;
  return [
    `**${headline(e)}** &ensp; ${links.open}`,
    "",
    ...(shared ? [dim(`_${plainNote(mdEsc(shared))}_`), ""] : []),
    `| | | ${dim("actual")} | ${dim("expected")} |`,
    "|:-|:-|:-|:-|",
    ...shown.map((i) => tableRow(i, shared)),
    ...(more > 0 || e.result.truncated ? ["", links.panel(`+${more}${e.result.truncated ? "+" : ""} more`, "See every mismatch")] : []),
    ...notices,
  ].join("\n");
}

/** Short ghost text shown at the end of the error line. */
export function inlineText(e: Explained, max = 2): string {
  const issues = ordered(e.result.issues);
  if (issues.length === 1 && issues[0]!.union) return headline(e);
  const names = issues.map((i) => clipPath(displayPath(i), 28)).join(", ");
  if (issues.length <= max || e.object) return clip(`${headline(e)}: ${names}`, 110);
  // Many problems: the kinds are what an end-of-line hint can say; the names are in the hover.
  const counts = new Map<string, number>();
  for (const i of issues) counts.set(KIND_INLINE[i.kind], (counts.get(KIND_INLINE[i.kind]) ?? 0) + 1);
  return `${headline(e)}: ${[...counts].map(([k, n]) => `${n} ${k}`).join(", ")}`;
}

// ---------------------------------------------------------------- titles

/** A piece of a card title: plain words, or a name or type set as code. */
export type Seg = string | { code: string };

const nameSeg = (i: Issue): Seg => ({ code: clipPath(displayPath(i), 48) });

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
      return [name, roleOf(i) === "return value" ? " returns the wrong type" : " has the wrong type"];
  }
}

/** What the compared thing is, for a heading over several problems. */
function identity(e: Explained): Seg[] {
  if (e.subject && (e.subject.kind !== "variable" || !e.rootLabel)) return e.subject.title.map((x, k) => (k === 0 && typeof x === "string" ? capital(x) : x));
  return e.rootLabel ? [{ code: clip(e.rootLabel, 72) }] : [];
}

/** A card's heading: the one problem in words, or what was compared and how much of it is wrong. */
export function summarize(e: Explained): Seg[] {
  const many = (n: number, what: string, who: Seg[]): Seg[] => (who.length ? [...who, ` · ${n} ${what}`] : [`${n} ${what}`]);
  if (e.object) {
    const issues = e.result.issues;
    const type: Seg = { code: clip(e.object.declared?.name ?? e.object.label, 60) };
    const inside = !!e.object.declared?.inside;
    if (issues.length === 1) return [{ code: issues[0]!.path }, inside ? " doesn't exist on an object in " : " doesn't exist on ", type];
    return many(issues.length, "properties don't exist", inside ? ["An object in ", type] : [type]);
  }
  const issues = ordered(e.result.issues);
  if (issues.length === 1 && !e.result.truncated) return titleFor(e, issues[0]!);
  return many(issues.length, `${e.result.truncated ? "or more " : ""}mismatches`, identity(e));
}

export const plainTitle = (segs: Seg[]) => segs.map((x) => (typeof x === "string" ? x : x.code)).join("");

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
    .replace(/([.[])/g, "<wbr>$1")
    .replace(/[A-Za-z0-9]{24,}/g, (word) => word.replace(/([a-z0-9])([A-Z])/g, "$1<wbr>$2"));
/** Path with its parent part muted and the last segment emphasised; `<wbr>` lets long names wrap. */
function pathHtml(label: string): string {
  const parent = parentPath(label);
  if (!parent) return `<b>${wbr(label)}</b>`;
  return `<span class="pre">${wbr(parent)}.</span><b>${wbr(label.slice(parent.length + 1))}</b>`;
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

/** One row of the comparison: name, actual, expected, and under them whatever qualifies it. */
function issueRow(i: Row, o: { label: string; at: number | undefined; also: string; shared: string | undefined; key: string; id: string }): string {
  const c = compared(i, o);
  const role = roleOf(i);
  const cells =
    kindCell(i) +
    `<span class="name" title="${html(displayPath(i))}">${gotoButton(ownLoc(i), pathHtml(o.label), "goto", "Go to the code", displayPath(i))}${role ? ` <span class="tag">${role}</span>` : ""}${o.at !== undefined ? `<span class="rl">L${o.at}</span>` : ""}${o.also}</span>` +
    sideCell("now", "actual", c.actual) +
    sideCell("exp", "expected", c.expected);
  const cls = `r item k-${i.kind}`;
  if (!c.more) return `<li class="${cls}">${cells}</li>`;
  return `<li class="fold" data-k="${html(o.key)}"><div class="${cls}">${cells}</div>${c.more}</li>`;
}

/** A single problem needs no table: its name is in the heading, so only the two sides are left to say. */
function singleBody(i: Row, o: { at: number | undefined; also: string; file: string; key: string; id: string; shared: undefined }): string {
  const c = compared(i, o);
  const mine = ownLoc(i);
  // With no row name to click, the reader's own code is reached by its line, or by its file when that is another one.
  const name = mine && mine.file !== o.file ? mine.file.split(/[\\/]/).pop()! : "";
  const link = !mine ? "" : o.at !== undefined ? lineButton(mine, o.at, `L${o.at}`, "goto rl") : name ? gotoButton(mine, html(name), "goto rl", "Go to the code") : "";
  const where = `${link}${o.also}`;
  const side = (label: string, content: string) => `<div class="side"><dt>${label}</dt><dd>${content}</dd></div>`;
  const more = c.more ?? "";
  const list = `<dl class="sides k-${i.kind}">${side("Actual", c.actual + where + (i.input ? "" : more))}${side("Expected", c.expected + (i.input ? more : ""))}</dl>`;
  return more ? `<div class="fold" data-k="${html(o.key)}">${list}</div>` : list;
}

/** Header location(s): one jump button, or one per line when an explanation covers several. */
function whereHtml(sites: { start: number; line: number }[] | undefined, file: string, index: number, line: number): string {
  if (!sites) return `<button type="button" class="jump" data-index="${index}" title="Go to the error" aria-label="Go to the error on line ${line}">line ${line}</button>`;
  return `<span class="sites"><span aria-hidden="true">lines </span>${sites.map((s) => lineButton({ file, start: s.start }, s.line, String(s.line), "goto site")).join(", ")}</span>`;
}

/** What does not explain the error but has to stay within reach: TypeScript's whole message, copying, reporting. */
const detailsHtml = (entries: { line: number; native: string }[], e: Explained) =>
  `<details><summary>Details</summary><div class="lbl">TypeScript's message</div><pre>${entries
    .map((x) => `${entries.length > 1 ? `line ${x.line}\n` : ""}${html(x.native)}`)
    .join("\n\n")}</pre>${actions(e)}</details>`;

const titleHtml = (segs: Seg[]) => segs.map((x) => (typeof x === "string" ? html(x) : `<code>${wbr(x.code)}</code>`)).join("");

/** The things to do with an explanation, after reading it. */
const actions = (e: Explained) =>
  `<span class="acts">${(["copy", "report"] as const)
    .map((act) => `<button type="button" class="act" data-act="${act}" data-file="${html(e.fileName)}" data-start="${e.start}">${act === "copy" ? "Copy report" : "Report a problem"}</button>`)
    .join("")}</span>`;

const card = (o: { active: boolean; index: number; starts: number[]; title: Seg[]; where: string; context: string; body: string; footer: string; style?: string }) =>
  `<section class="card${o.active ? " active" : ""}" data-index="${o.index}" data-starts="${o.starts.join(" ")}" aria-labelledby="t${o.index}"${o.style ? ` style="${o.style}"` : ""}>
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
  const shared = all.size === 1 && [...all][0] ? [...all][0]! : undefined; // the same note on every row is said once
  const lineOfIssue = (i: Issue) => {
    const loc = mineLoc(i); // never the line of a declaration: "L12" always means the reader's code
    return loc && lineAt && loc.file === e.fileName ? lineAt(loc) : undefined;
  };
  const sites = group.flatMap((g) => g.explained.sites ?? [{ start: g.explained.start, line: g.explained.line }]).sort((a, b) => a.line - b.line);
  const many = sites.length > 1;
  const rowLines = issues.map(lineOfIssue).filter((n): n is number => n !== undefined);
  const multi = !many && rowLines.some((n) => n !== e.line); // problems live on different lines: say so per row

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
  const options = (i: Row) => {
    // Stable across edits elsewhere in the file, so a list someone opened stays open.
    const base = `${e.fileName}|${e.rootLabel ?? ""}|${displayPath(i)}|${i.kind}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return { at: multi ? lineOfIssue(i) : undefined, also: elsewhere(issues.indexOf(i)), key: `${base}|${n}`, id: uid() };
  };
  const row = (i: Row, label: string) => issueRow(i, { ...options(i), label, shared });
  const single = issues.length === 1 && !e.result.truncated;
  const body = single
    ? singleBody(issues[0]!, {
        ...options(issues[0]!),
        // Any line the heading does not already offer, however many lines the card covers.
        at: [lineOfIssue(issues[0]!)].find((n) => n !== undefined && !sites.some((s) => s.line === n)),
        file: e.fileName,
        shared: undefined,
      })
    : `<div class="grid">${tableHead(["", "Property", "Actual", "Expected"])}<ul class="rows">${clusters(issues)
        .map((c) => {
          if (!c.parent || c.items.length < 2) return c.items.map((i) => row(i, clipPath(displayPath(i), 56))).join("");
          const rows = c.items.map((i) => row(i, displayPath(i).slice(c.parent.length + 1))).join("");
          return `<li><details class="group" open data-k="${html(`${e.fileName}|${e.rootLabel ?? ""}|group|${c.parent}`)}"><summary class="gh" title="${html(c.parent)}"><span class="pre">${wbr(clipPath(c.parent, 72))}</span></summary><ul class="rows">${rows}</ul></details></li>`;
        })
        .join("")}</ul></div>`;

  // Under the title: where in the code, then whatever applies to every row. The count and the name are in the title.
  const where = ({ explained: x, codeLine: text }: PanelItem) =>
    x.subject?.code ?? (x.subject && x.subject.kind !== "variable" ? plainTitle(x.subject.title) : undefined) ?? x.rootLabel ?? text.trim().replace(/[;,{(]+$/, "").trim();
  let roots = new Set(group.map(where));
  // Several calls share one card: what they hand the value to still places it.
  if (roots.size > 1 && group.every((g) => g.explained.subject)) roots = new Set(group.map((g) => plainTitle(g.explained.subject!.title)));
  const root = roots.size === 1 ? [...roots][0]! : "";
  // Said once: not again under a heading that already says it.
  const heading = plainTitle(summarize(e)).toLowerCase();
  // A variable that is itself the mismatch: the heading names it and "Expected" already shows its type.
  const restated = single && issues[0]!.path === "" && root === e.rootLabel;
  const titled = restated || heading.includes(root.toLowerCase()) || (!single && identity(e).length > 0 && !e.subject?.code);
  const context = [
    root && !titled ? `<code title="${html(root)}">${html(midClip(root, 90))}</code>` : "",
    shared && !single ? html(shared) : "",
    e.overloaded ? "Overloaded call: compared with one overload" : "",
    e.result.incomplete ? "Too large to analyse fully: some mismatches may be missing" : "",
  ].filter(Boolean).join(" · ");

  // Columns as wide as what is in them, so the eye does not cross a gap to get from actual to expected.
  const widest = (lengths: number[], min: number, max: number) => Math.min(max, Math.max(min, ...lengths));
  // A grouped row shows its leaf, indented; any other row shows the whole path.
  const names = clusters(issues).flatMap((c) => c.items.map((i) => displayPath(i).length - (c.parent && c.items.length > 1 ? c.parent.length - 3 : 0) + roleOf(i).length));
  const nameWidth = widest(names.map((n) => n + 6), 14, 54);
  // Notes and member lists are prose beside a type: give them room before they break into a tower.
  const actualWidth = widest(issues.map((i) => Math.max(plainParts(sides(i).actual).length + 2, (locationOf(i)?.path.length ?? -99) + 12, i.within || i.union || noteOf(i) || i.lookalikes ? 30 : 0)), 12, 40);
  return card({
    active: group.some((g) => g.active),
    index,
    starts: group.flatMap((g) => g.explained.ranges.map((r) => r.start)),
    title: summarize(e),
    where: whereHtml(many ? sites : undefined, e.fileName, index, e.line),
    context,
    body,
    style: single ? "" : `--name:${nameWidth}ch;--actual:${actualWidth}ch`,
    footer: detailsHtml(group.map((g) => ({ line: g.explained.line, native: g.explained.native })), e),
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
.context{margin-top:1px;color:var(--dim);font-size:11px;line-height:16px;overflow-wrap:anywhere}.context code{font-size:11px;color:var(--dim)}
.where{font-size:11px;line-height:18px;color:var(--dim);white-space:nowrap;text-align:right}.sites{white-space:normal}.jump,.site{color:var(--link)}
.r{display:grid;grid-template-columns:16px minmax(0,var(--name,28ch)) minmax(0,var(--actual,24ch)) minmax(30%,1fr);column-gap:16px;align-items:baseline;padding:3px 12px;line-height:18px}
.r.prop{grid-template-columns:16px minmax(0,28ch) minmax(0,1fr)}
.sides{margin:0;padding:1px 12px 3px}.side{display:grid;grid-template-columns:64px minmax(0,1fr);column-gap:8px;align-items:baseline;line-height:20px}.side dt{color:var(--dim);font-size:11px}.side dd{margin:0;min-width:0;overflow-wrap:anywhere}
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
.pre,.dim,.note,.rl,.tag{color:var(--dim)}.note{display:block;font-size:11px;line-height:16px}.rl{font-size:11px;margin-left:8px}
.tag{font-family:var(--vscode-font-family,system-ui);font-size:11px;white-space:nowrap}
.alt{display:block}
.gh{display:flex;gap:8px;align-items:center;padding:5px 12px 2px;border-top:1px solid var(--hair);font-family:var(--mono);font-size:12px}
.gh::before{content:"";width:5px;height:5px;margin:0 5px 0 4px;border:solid var(--dim);border-width:0 1px 1px 0;transform:rotate(-45deg);flex:none}
.group[open]>.gh::before{transform:rotate(45deg)}
.group .item,.group .fold{border-top:0}.group .item{padding-top:2px;padding-bottom:2px}.group .name{padding-left:14px}
.chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:3px}
.chip{display:inline-block;border:1px solid var(--vscode-contrastBorder,transparent);background:color-mix(in srgb,var(--fg) 8%,transparent);border-radius:3px;padding:0 5px;line-height:17px;font-size:11px}
.toggle{display:block;color:var(--link);font-size:11px;line-height:16px}.toggle::after{content:" ▸"}.fold.open .toggle::after{content:" ▾"}
.all{padding:2px 12px 8px 44px}.sides .all{padding:0 0 4px}
.goto:hover,.jump:hover,.toggle:hover{text-decoration:underline;text-underline-offset:2px}.goto:hover code,.goto:hover b{color:var(--link)}
.t-str{color:var(--vscode-debugTokenExpression-string,#ce9178)}.t-num{color:var(--vscode-debugTokenExpression-number,#b5cea8)}.t-bool{color:var(--vscode-debugTokenExpression-boolean,#4e94ce)}.t-nil{color:var(--warn)}
.alt.similar-name,.alt.typescript{color:var(--dim)}.alt .goto code{color:var(--link)}
.has{padding:2px 12px}.has summary{color:var(--dim);font-size:11px}.has summary::before{content:"▸ "}.has[open] summary::before{content:"▾ "}
.has ul{list-style:none;margin:4px 0 2px;padding:0;columns:260px;column-gap:18px}.has li{break-inside:avoid;overflow-wrap:anywhere}
footer{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:baseline;padding:2px 12px 4px;color:var(--dim);font-size:11px}.acts{display:flex;gap:12px;margin:4px 0}footer .lbl{margin-top:4px}footer pre{max-height:240px;overflow:auto}.act:hover{color:var(--fg);text-decoration:underline}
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
  .r .lbl{position:static;display:inline-block;width:64px;height:auto;overflow:visible;clip-path:none;color:var(--dim);font-size:11px}
  .r .chips,.r .toggle,.r .note{margin-left:64px}
  .r+.all{padding-left:36px}
  header{flex-wrap:wrap;gap:2px 12px}.title{flex-basis:100%}
}
@container (max-width:380px){
  .r .chips,.r .toggle{margin-left:0}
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
