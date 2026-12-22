import type { Explained } from "./explain.ts";
import type { Issue, Loc } from "./diff.ts";

/** Codicon path data (16x16), inlined so the panel needs no font file. */
const ICON_PATH = {
  error: "M8 1C4.14 1 1 4.14 1 8C1 11.86 4.14 15 8 15C11.86 15 15 11.86 15 8C15 4.14 11.86 1 8 1ZM8 14C4.691 14 2 11.309 2 8C2 4.691 4.691 2 8 2C11.309 2 14 4.691 14 8C14 11.309 11.309 14 8 14ZM10.854 5.854L8.708 8L10.854 10.146C11.049 10.341 11.049 10.658 10.854 10.853C10.756 10.951 10.628 10.999 10.5 10.999C10.372 10.999 10.244 10.95 10.146 10.853L8 8.707L5.854 10.853C5.756 10.951 5.628 10.999 5.5 10.999C5.372 10.999 5.244 10.95 5.146 10.853C4.951 10.658 4.951 10.341 5.146 10.146L7.292 8L5.146 5.854C4.951 5.659 4.951 5.342 5.146 5.147C5.341 4.952 5.658 4.952 5.853 5.147L7.999 7.293L10.145 5.147C10.34 4.952 10.657 4.952 10.852 5.147C11.047 5.342 11.047 5.659 10.852 5.854H10.854Z",
  add: "M8 1.5C8 1.22386 7.77614 1 7.5 1C7.22386 1 7 1.22386 7 1.5V7H1.5C1.22386 7 1 7.22386 1 7.5C1 7.77614 1.22386 8 1.5 8H7V13.5C7 13.7761 7.22386 14 7.5 14C7.77614 14 8 13.7761 8 13.5V8H13.5C13.7761 8 14 7.77614 14 7.5C14 7.22386 13.7761 7 13.5 7H8V1.5Z",
  warning: "M14.831 11.965L9.206 1.714C8.965 1.274 8.503 1 8 1C7.497 1 7.035 1.274 6.794 1.714L1.169 11.965C1.059 12.167 1 12.395 1 12.625C1 13.383 1.617 14 2.375 14H13.625C14.383 14 15 13.383 15 12.625C15 12.395 14.941 12.167 14.831 11.965ZM13.625 13H2.375C2.168 13 2 12.832 2 12.625C2 12.561 2.016 12.5 2.046 12.445L7.671 2.195C7.736 2.075 7.863 2 8 2C8.137 2 8.264 2.075 8.329 2.195L13.954 12.445C13.984 12.501 14 12.561 14 12.625C14 12.832 13.832 13 13.625 13ZM8.75 11.25C8.75 11.664 8.414 12 8 12C7.586 12 7.25 11.664 7.25 11.25C7.25 10.836 7.586 10.5 8 10.5C8.414 10.5 8.75 10.836 8.75 11.25ZM7.5 9V5.5C7.5 5.224 7.724 5 8 5C8.276 5 8.5 5.224 8.5 5.5V9C8.5 9.276 8.276 9.5 8 9.5C7.724 9.5 7.5 9.276 7.5 9Z",
  swap: "M11.3536 1.64645C11.1583 1.45118 10.8417 1.45118 10.6464 1.64645C10.4512 1.84171 10.4512 2.15829 10.6464 2.35355L12.2929 4H2.5C2.22386 4 2 4.22386 2 4.5C2 4.77614 2.22386 5 2.5 5H12.2929L10.6464 6.64645C10.4512 6.84171 10.4512 7.15829 10.6464 7.35355C10.8417 7.54882 11.1583 7.54882 11.3536 7.35355L13.8536 4.85355C14.0488 4.65829 14.0488 4.34171 13.8536 4.14645L11.3536 1.64645ZM5.35355 9.35355C5.54882 9.15829 5.54882 8.84171 5.35355 8.64645C5.15829 8.45118 4.84171 8.45118 4.64645 8.64645L2.14645 11.1464C1.95118 11.3417 1.95118 11.6583 2.14645 11.8536L4.64645 14.3536C4.84171 14.5488 5.15829 14.5488 5.35355 14.3536C5.54882 14.1583 5.54882 13.8417 5.35355 13.6464L3.70711 12H13.5C13.7761 12 14 11.7761 14 11.5C14 11.2239 13.7761 11 13.5 11H3.70711L5.35355 9.35355Z",
} as const;
const KIND_ICON_NAME: Record<Issue["kind"], keyof typeof ICON_PATH> = {
  missing: "add",
  "wrong-type": "error",
  "maybe-undefined": "warning",
  "unknown-prop": "warning",
  rename: "swap",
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
export const kindText = (i: Issue) => (i.kind === "maybe-undefined" ? `Possibly ${nullishWord(i).replace(" or undefined", "/undefined")}` : KIND_TEXT[i.kind]);

export const KIND_TEXT: Record<Issue["kind"], string> = {
  missing: "Missing",
  "wrong-type": "Type mismatch",
  "maybe-undefined": "Possibly undefined",
  "unknown-prop": "Unknown property",
  rename: "Possible rename",
};
/** Lower-case wording for the end-of-line hint. */
const KIND_INLINE: Record<Issue["kind"], string> = {
  missing: "missing",
  "wrong-type": "mismatched",
  "maybe-undefined": "possibly undefined",
  "unknown-prop": "unknown",
  rename: "possible rename",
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
  return issues.length >= minDifferences || !!truncated || /\band \d+ more\b/.test(e.native) || isWall(e.native);
}

export function headline(e: Explained) {
  const { issues, truncated } = e.result;
  return `${issues.length}${truncated ? "+" : ""} difference${issues.length === 1 ? "" : "s"}`;
}


const PARAM = /^(.+)\(([A-Za-z_$][\w$]*)\)$/;
/** `onClick(event)`: the mismatch is in a callback's parameter, not in the value itself. */
export function paramOf(i: Issue): { path: string; name: string } | undefined {
  if (i.kind !== "wrong-type") return undefined;
  const m = PARAM.exec(i.path);
  return m ? { path: m[1]!, name: m[2]! } : undefined;
}
export const displayPath = (i: Issue) => paramOf(i)?.path ?? (i.path || "(value)");

/** "923 other parts match" is noise when the target has hundreds of props (React's ComponentProps), so only say it when it's small. */
export function matchedPhrase(n: number): string {
  if (n === 0) return "";
  if (n > 50) return "everything else matches";
  return `${n} other part${n === 1 ? "" : "s"} match`;
}

/** Plain-text one-liner for a problem (CLI report and ghost text). */
export function plainDetail(i: Issue): string {
  const param = paramOf(i);
  if (param) return `takes (${param.name}: ${i.expected}) but is called with ${i.actual}`;
  switch (i.kind) {
    case "missing":
      return `expected ${i.expected}`;
    case "rename":
      return `possible rename to ${i.expected}`;
    case "unknown-prop":
      return i.expected === "{…}" ? "not expected here" : `not a property of ${i.expected}`;
    default:
      return `${i.actual}  →  expected ${i.expected}`;
  }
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
  return i.note;
}

/** Keeps both ends of a long name: `organizationDisplayName…LegalDocuments`. */
export function midClip(s: string, max: number): string {
  if (s.length <= max) return s;
  const keep = max - 1;
  const head = Math.ceil(keep * 0.55);
  return `${s.slice(0, head)}…${s.slice(s.length - (keep - head))}`;
}

export const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1) + "…" : s);

const code = (s: string) => {
  const t = clipType(s);
  return t.includes("`") ? `\`\` ${t} \`\`` : `\`${t}\``;
};

const GLYPH: Record<Issue["kind"], { ch: string; color: string }> = {
  "wrong-type": { ch: "$(error)", color: "var(--vscode-editorError-foreground)" },
  missing: { ch: "$(add)", color: "var(--vscode-editorInfo-foreground)" },
  "maybe-undefined": { ch: "$(warning)", color: "var(--vscode-editorWarning-foreground)" },
  "unknown-prop": { ch: "$(warning)", color: "var(--vscode-editorWarning-foreground)" },
  rename: { ch: "$(arrow-swap)", color: "var(--vscode-editorWarning-foreground)" },
};

const mdEsc = (t: string) => t.replace(/[\\[\]*_`<>$]/g, (c) => `&#${c.charCodeAt(0)};`);
const INDENT = "&emsp;&emsp;";

/** The part of a problem's line after its path, e.g. `string → number ⤴`. */
let sharedHoverNote: string | undefined;
function hoverDetail(i: Issue): string {
  const own = noteOf(i);
  const noteText = own && own !== sharedHoverNote ? own : undefined;
  const note = noteText ? ` - _${noteText.replace(/[_*]/g, "")}_` : "";
  const typeLink = i.source && i.target && !sameLoc(i.source, i.target) ? ` [⤴](${gotoUri(i.target)} "Go to the expected type")` : "";
  const param = paramOf(i);
  if (param) return `takes ${code(`${param.name}: ${i.expected}`)}, but is called with ${code(i.actual ?? "?")}${typeLink}${note}`;
  switch (i.kind) {
    case "missing":
      return `is missing, expected ${code(i.expected)}${typeLink}${note}`;
    case "rename":
      return `possible rename: ${i.target ? `[${code(i.expected)}](${gotoUri(i.target)} "Go to the expected property")` : code(i.expected)} (${code(i.actual ?? "?")})`;
    case "maybe-undefined":
      return `may be \`${nullishWord(i)}\`, expected ${code(i.expected)}${typeLink}${note}`;
    case "unknown-prop":
      return `${i.expected === "{…}" ? "is not expected here" : `is not a property of ${code(i.expected)}`}${note}`;
    default:
      return `${code(i.actual ?? "?")} → ${code(i.expected)}${typeLink}${note}`;
  }
}

/** One problem, one line: glyph, linked path label, detail. */
function hoverRow(i: Issue, label: string, indent: string): string {
  const g = GLYPH[i.kind];
  const mark = `<span style="color:${g.color};">${g.ch}</span>`;
  const go = i.source ?? i.target;
  // Full path from the root, with the shared prefix muted and the property itself in bold.
  const split = /^(.*\.)([^.]+)$/.exec(label);
  const prefix = split ? `<span style="color:var(--vscode-descriptionForeground,#8b8b8b);">${mdEsc(split[1]!)}</span>` : "";
  const text = `**${mdEsc(split ? split[2]! : label)}**`;
  const where = prefix + (go ? `[${text}](${gotoUri(go)} "Go to the property")` : text);
  return `${indent}${mark} ${where} ${hoverDetail(i)}`;
}

const topKey = (i: Issue) => {
  const p = displayPath(i);
  const dot = p.indexOf(".");
  return dot < 0 ? p : p.slice(0, dot);
};

/** Groups problems by their top-level property, so long shared prefixes are said once instead of on every line. */
export function groupIssues(issues: Issue[]): Map<string, Issue[]> {
  const groups = new Map<string, Issue[]>();
  for (const i of issues) groups.set(topKey(i), [...(groups.get(topKey(i)) ?? []), i]);
  return groups;
}

function hoverRows(issues: Issue[], rootLabel?: string): string[] {
  const out: string[] = [];
  if (rootLabel && issues.length > 1) out.push(`**${mdEsc(midClip(rootLabel, 60))}**`);
  // One flat list of full paths from the root; problems under the same top-level property stay adjacent.
  for (const list of groupIssues(issues).values()) for (const i of list) out.push(hoverRow(i, clipPath(displayPath(i), Math.max(36, 84 - plainDetail(i).length)), ""));
  return out;
}

const MAX_HOVER_ROWS = 10;

/** Markdown for the hover (needs supportHtml; the command link needs isTrusted for typetangle.showPanel). */
export function hoverMarkdown(e: Explained, offset?: number): string {
  const issues = e.result.issues;
  // A note that every row would repeat ("closest match (1 of 12): ...") is said once under the header.
  const notes = new Set(issues.map((i) => noteOf(i) ?? ""));
  sharedHoverNote = issues.length > 1 && notes.size === 1 && [...notes][0] ? [...notes][0] : undefined;
  try {
    return hoverMarkdownBody(e, offset);
  } finally {
    sharedHoverNote = undefined;
  }
}

function hoverMarkdownBody(e: Explained, offset?: number): string {
  const issues = e.result.issues;
  // Only when TypeScript already split the error into one squiggle per problem does the cursor pick a problem out of the list.
  // A single error is one squiggle: hovering it is about all of it, wherever inside it the cursor happens to be.
  // The problem(s) whose property contains the cursor; the innermost property wins (hovering `port` inside `server` is about `port`).
  const inScope = offset === undefined ? [] : issues.filter((i) => i.scope && offset >= i.scope.start && offset <= i.scope.end);
  const tightest = Math.min(...inScope.map((i) => i.scope!.end - i.scope!.start));
  const byName = offset === undefined ? [] : issues.filter((i) => i.source && i.source.file === e.fileName && offset >= i.source.start && offset <= (i.source.end ?? i.source.start));
  const focus = inScope.length ? inScope.filter((i) => i.scope!.end - i.scope!.start === tightest) : byName;
  const scoped = e.ranges.length > 1 && focus.length > 0 && focus.length < issues.length;
  const shown = issues.slice(0, MAX_HOVER_ROWS);
  const more = issues.length - shown.length;
  // TypeScript's own message already covers the squiggle under the cursor; what it cannot say is what else is wrong nearby.
  const otherPaths = issues.filter((i) => !focus.includes(i));
  const alsoLine = `Also wrong: ${otherPaths.slice(0, 6).map((i) => `\`${clipPath(displayPath(i), 28)}\``).join(" · ")}${otherPaths.length > 6 ? ` · +${otherPaths.length - 6} more` : ""}`;
  const rootName = e.rootLabel?.split(":")[0];
  const body = scoped ? alsoLine : hoverRows(shown, e.rootLabel).join("  \n");
  return [
    `**TypeTangle** · ${scoped ? `${plural(issues.length, "difference")}${rootName ? ` in \`${rootName}\`` : ""}` : headline(e)} · [Copy report](command:typetangle.copyReport?${encodeURIComponent(JSON.stringify([e.fileName, e.start]))} "Copy a plain-text report for a PR, Slack or an AI assistant") · [Report a problem](command:typetangle.reportIssue?${encodeURIComponent(JSON.stringify([e.fileName, e.start]))} "Copy the report to your clipboard and open a blank issue. Review it before you paste")`,
    ...(sharedHoverNote ? [`_${sharedHoverNote.replace(/[_*]/g, "")}_`] : []),
    "",
    body,
    ...(scoped ? ["", "[Open all in the TypeTangle panel](command:typetangle.showPanel)"] : more > 0 || e.result.truncated ? ["", `_+${more}${e.result.truncated ? "+" : ""} more_ · [Open all in the TypeTangle panel](command:typetangle.showPanel)`] : []),
    ...(e.overloaded ? ["", "_Overloaded call: compared against one overload._"] : []),
    ...(e.result.incomplete ? ["", "_⚠ Analysis incomplete - the structure is deeper or larger than TypeTangle walks, so some problems may be missing._"] : []),
  ].join("\n");
}

/** Short ghost text shown at the end of the error line. */
export function inlineText(e: Explained, max = 2): string {
  const issues = e.result.issues;
  if (issues.length <= max) return clip(`${headline(e)}: ${issues.map((i) => clipPath(displayPath(i), 28)).join(", ")}`, 110);
  // Many problems: the kinds are what an end-of-line hint can say; the names are in the hover.
  const counts = new Map<string, number>();
  for (const i of issues) counts.set(KIND_INLINE[i.kind], (counts.get(KIND_INLINE[i.kind]) ?? 0) + 1);
  return `${headline(e)}: ${[...counts].map(([k, n]) => `${n} ${k}`).join(", ")}`;
}

const html = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export interface PanelItem {
  explained: Explained;
  /** line text of the error, shown as a header */
  codeLine: string;
  active: boolean;
  index: number;
  /** 1-based line of a source location in the explained file, so rows can say where they really are */
  lineAt?: (loc: Loc) => number;
}

const TYPE_TOKEN = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`|\b(?:string|number|boolean|bigint|symbol|undefined|null|true|false)\b|-?\b\d+(?:\.\d+)?\b/g;
/** Type text with theme-matched colors: keywords, literals, and undefined/null in the warning color. */
function typeHtml(t: string): string {
  let out = "";
  let last = 0;
  for (const m of t.matchAll(TYPE_TOKEN)) {
    const tok = m[0];
    const cls = /^["'`]/.test(tok) ? "t-str" : /^-?\d/.test(tok) ? "t-num" : tok === "string" ? "t-kwstr" : tok === "number" || tok === "bigint" ? "t-kwnum" : tok === "boolean" || tok === "true" || tok === "false" ? "t-bool" : tok === "undefined" || tok === "null" ? "t-nil" : "t-kw";
    out += html(t.slice(last, m.index)) + `<span class="${cls}">${html(tok)}</span>`;
    last = m.index! + tok.length;
  }
  return out + html(t.slice(last));
}
/** Path with its parent part muted and the last segment emphasised; `<wbr>` lets long names wrap. */
function pathHtml(label: string): string {
  const wbr = (x: string) => html(x).replace(/([.[])/g, "$1<wbr>");
  const cut = Math.max(label.lastIndexOf("."), label.lastIndexOf("[") > 0 ? label.lastIndexOf("[") : -1);
  if (cut <= 0 || cut >= label.length - 1) return wbr(label);
  const split = label[cut] === "." ? cut + 1 : cut;
  return `<span class="pre">${wbr(label.slice(0, split))}</span>${wbr(label.slice(split))}`;
}

/** Body of the panel webview. Uses VS Code theme variables, with dark fallbacks for standalone previews. */
export function panelHtml(items: PanelItem[], fileLabel: string, note = "No type errors in"): string {
  const cards = items
    .map(({ explained: e, codeLine, active, index, lineAt }) => {
      const link = (loc: Loc | undefined, text: string, cls = "goto") =>
        loc ? `<button type="button" class="${cls}" data-file="${html(loc.file)}" data-start="${loc.start}" title="${cls === "goto" ? "Go to source" : "Go to the expected type"}"${cls === "goto" ? "" : ' aria-label="Go to the expected type"'}>${text}</button>` : text;
      const notes = new Set(e.result.issues.map((i) => noteOf(i) ?? ""));
      const shared = notes.size === 1 && [...notes][0] ? [...notes][0]! : undefined; // the same note on every row is said once
      const lineOfIssue = (i: Issue) => {
        const loc = i.source ?? i.parent?.source;
        return loc && lineAt && loc.file === e.fileName ? lineAt(loc) : undefined;
      };
      const allLines = e.result.issues.map(lineOfIssue).filter((n): n is number => n !== undefined);
      const lo = Math.min(e.line, ...allLines);
      const hi = Math.max(e.line, ...allLines);
      const multi = hi > lo; // problems live on different lines: say so per row
      const row = (i: Issue, label: string) => {
        const at = multi ? lineOfIssue(i) : undefined;
        const where = at !== undefined ? `<span class="rl">L${at}</span>` : "";
        const go = i.source ?? i.target;
        const param = paramOf(i);
        const typeLink = i.source && i.target && !sameLoc(i.source, i.target) ? ` ${link(i.target, "⤴", "goto type")}` : "";
        const code = (t: string) => `<code>${typeHtml(t)}</code>`;
        const plain = (t: string) => `<code>${html(t)}</code>`;
        const note = noteOf(i) && !shared ? `<div class="note">${html(noteOf(i)!)}</div>` : "";
        const spans = i.kind === "rename" || i.kind === "unknown-prop";
        let cells: string;
        if (i.kind === "rename") {
          cells = `<td class="span" colspan="2">rename to ${link(i.target, plain(i.expected))} <span class="dim">(${code(i.actual ?? "")})</span></td>`;
        } else if (i.kind === "unknown-prop") {
          cells = `<td class="span" colspan="2">${i.expected === "{…}" ? "not expected here" : `not a property of ${plain(i.expected)}`}${note}</td>`;
        } else {
          // A callback's parameter is contravariant: what you wrote (`(event: string)`) is the actual side, and what the caller
          // passes in (`MouseEvent`) is what it should accept. The engine's expected/actual follow the comparison direction, so swap here.
          const actual = i.kind === "missing" ? `<span class="dim">-</span>` : param ? `${plain(`(${param.name}: `)}${code(i.expected)}${plain(")")} <span class="dim">parameter</span>` : code(i.actual ?? "");
          const expected = param ? code(i.actual ?? "") : code(i.expected);
          cells = `<td class="act" data-l="actual">${actual}</td><td class="exp" data-l="expected">${expected}${typeLink}${note}</td>`;
        }
        void spans;
        return `<tr class="k-${i.kind}"><td class="kind"><span class="kd">${iconSvg(i.kind)}${kindText(i)}</span></td><td class="path" title="${html(displayPath(i))}">${link(go, pathHtml(label))}${where}</td>${cells}</tr>`;
      };
      const rooted = !!e.rootLabel && e.result.issues.length > 1;
      // One flat list of full paths from the root; problems under the same top-level property sit together, with a firmer line between clusters.
      let prevKey: string | undefined;
      const rows =
        (rooted ? `<tr class="root"><td colspan="4" title="${html(e.rootLabel!)}">${html(midClip(e.rootLabel!, 64))}</td></tr>` : "") +
        [...groupIssues(e.result.issues).values()]
          .flat()
          .map((i) => {
            const key = topKey(i);
            const r = row(i, clipPath(displayPath(i), 48));
            const boundary = prevKey !== undefined && key !== prevKey;
            prevKey = key;
            return boundary ? r.replace('<tr class="', '<tr class="cl ') : r;
          })
          .join("");
      return `<section class="card${active ? " active" : ""}" data-index="${index}">
  <header><button type="button" class="jump" data-index="${index}" title="Go to the error">${multi ? `lines ${lo}-${hi}` : `line ${e.line}`}</button><code class="src">${e.ranges.length > 1 ? `TypeScript reports ${e.ranges.length} separate errors here` : html(codeLine.trim().slice(0, 90))}</code><span class="count">${headline(e)}</span></header>
  <table><thead><tr><th></th><th>Property</th><th>Actual</th><th>Expected</th></tr></thead>${rows}</table>
  <footer>${[shared ?? "", matchedPhrase(e.result.matched), e.overloaded ? "overloaded call, compared against one overload" : ""].filter(Boolean).join(" · ")}<details><summary>Original diagnostic</summary><pre>${html(e.native.split("\n").slice(0, 6).join("\n"))}</pre></details></footer>
</section>`;
    })
    .join("\n");
  const empty = `<p class="empty">${html(note)} <b>${html(fileLabel)}</b></p><p><button type="button" class="example">Try an example</button></p>`;
  return `<style>
:root{--bg:var(--vscode-panel-background,#1e1e1e);--fg:var(--vscode-foreground,#ccc);--dim:var(--vscode-descriptionForeground,#8b8b8b);--line:var(--vscode-panel-border,#383838);--card:var(--vscode-editor-background,#1f1f1f);--err:var(--vscode-editorError-foreground,#f14c4c);--warn:var(--vscode-editorWarning-foreground,#cca700);--info:var(--vscode-textLink-foreground,#4daafc);--mono:var(--vscode-editor-font-family,Menlo,Consolas,monospace)}
body{background:var(--bg);color:var(--fg);font:13px/1.5 var(--vscode-font-family,system-ui,sans-serif);margin:0;padding:10px 14px}
h2{font-size:12px;font-weight:600;color:var(--dim);margin:0 0 10px}
.card{container-type:inline-size;background:var(--card);border:1px solid var(--line);border-radius:6px;margin-bottom:10px;overflow:hidden}
.card.active{border-color:var(--info)}
header{display:flex;gap:10px;align-items:center;padding:7px 10px;border-bottom:1px solid var(--line)}
button{background:none;border:0;padding:0;margin:0;font:inherit;letter-spacing:inherit;color:inherit;text-align:left;cursor:pointer}
.example{cursor:pointer;background:var(--vscode-button-background,#0e639c);color:var(--vscode-button-foreground,#fff);border:0;border-radius:2px;padding:4px 12px;font:inherit}
button:focus-visible,summary:focus-visible{outline:1px solid var(--vscode-focusBorder,#007fd4);outline-offset:2px;border-radius:2px}
.jump{color:var(--info);font-family:var(--mono);font-size:12px}
.src{flex:1;color:var(--dim);font-family:var(--mono);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rl{color:var(--dim);font-size:11px;font-weight:400;margin-left:8px}
.count{font-weight:600;color:var(--err);white-space:nowrap}
table{border-collapse:collapse;width:100%;table-layout:auto}
td{padding:5px 10px;vertical-align:top;min-width:0;border-bottom:1px solid color-mix(in srgb,var(--line) 50%,transparent)}
tr:last-child td{border-bottom:0}
.kind{white-space:nowrap;width:1%}
.kd{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:var(--err)}.ic{flex:none}
.k-missing .kd{color:var(--info)}
.k-maybe-undefined .kd,.k-unknown-prop .kd,.k-rename .kd{color:var(--warn)}
.path{font-family:var(--mono);font-size:12px;font-weight:500;width:34%;max-width:34%;padding-right:14px;overflow-wrap:anywhere;word-break:break-word}
th{font-size:11px;font-weight:500;color:var(--dim);text-align:left;padding:4px 10px;border-bottom:1px solid var(--line)}
.act{width:22%;padding-right:14px}.dim{color:var(--dim)}
td.span{color:var(--fg)}
tr.root td{padding:7px 10px 6px;font-family:var(--mono);font-size:12px;font-weight:700;color:var(--fg);border-bottom:1px solid var(--line);background:color-mix(in srgb,var(--info) 12%,transparent)}
tr.cl{border-top:1px solid color-mix(in srgb,var(--fg) 30%,transparent)}

@container (max-width:640px){
  thead{display:none}
  tr{display:grid;grid-template-columns:140px 1fr 1fr;column-gap:4px}
  table,tbody{display:block;width:100%}
  tr.root,tr.root td{display:block}
  td{border-bottom:0;padding:3px 10px}
  .kind{grid-column:1;grid-row:1}
  .path{grid-column:2 / 4;grid-row:1;width:auto;max-width:none;padding-right:10px}
  .act{grid-column:2;grid-row:2;width:auto;padding-top:0;padding-bottom:6px}
  .exp{grid-column:3;grid-row:2;padding-top:0;padding-bottom:6px}
  td.span{grid-column:2 / 4;grid-row:2;padding-top:0;padding-bottom:6px}
  .act::before,.exp::before{content:attr(data-l) " ";color:var(--dim);font-size:11px}
}
.goto:hover{color:var(--info);text-decoration:underline}
.pre{color:var(--dim);font-weight:400}
.t-str{color:var(--vscode-debugTokenExpression-string,#ce9178)}.t-num{color:var(--vscode-debugTokenExpression-number,#b5cea8)}
.t-kwstr{color:var(--vscode-symbolIcon-stringForeground,#ce9178)}.t-kwnum{color:var(--vscode-symbolIcon-numberForeground,#b5cea8)}.t-bool{color:var(--vscode-symbolIcon-booleanForeground,#569cd6)}
.t-nil{color:var(--warn)}.t-kw{color:inherit}.goto.type{color:var(--dim);font-size:11px;text-decoration:none}
code{font-family:var(--mono);font-size:12px}.arrow{color:var(--dim)}.note{color:var(--dim);font-size:11px}
footer{padding:5px 10px;color:var(--dim);font-size:11px;border-top:1px solid var(--line)}
details{display:inline-block;margin-left:10px}summary{cursor:pointer}pre{white-space:pre-wrap;color:var(--dim);margin:4px 0 0}
.empty{color:var(--dim);padding:16px 4px}
</style>
<h2>TypeTangle · ${html(fileLabel)}</h2>
${items.length ? cards : empty}`;
}
