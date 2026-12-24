// Prepares the usability test in docs/usability-test.md: npm run usability [-- participants]
// Writes out/usability/: the scenario files without their comments (they give the answers away), and a score sheet with
// everyone's order already worked out. test/usability.test.ts checks the files and the answer key against the compiler.
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");

export interface Scenario {
  id: string;
  set: "A" | "B" | "practice";
  kind: string;
  file: string;
  line: number;
  /** The last line, when TypeScript marks more than one for the same comparison. */
  to?: number;
  /** Every place that has to change, worked out by hand from the source, and an edit that settles it. */
  key: { what: string; fix: [string, string] }[];
  /** Asked once the list is given. */
  probe: { ask: string; has: string; needs: string };
}

/** A and B are matched pair by pair: the same kind of mistake, at about the same size. */
export const SCENARIOS: Scenario[] = [
  {
    id: "P1", set: "practice", kind: "practice", file: "17-closest-variant.ts", line: 22,
    key: [
      { what: "status", fix: ['declare const status: "open" | "paid" | "refunded"', 'declare const status: "open" | "paid"'] },
      { what: "total", fix: ['total: "12"', "total: 12"] },
    ],
    probe: { ask: "total", has: "a string", needs: "a number" },
  },
  {
    id: "P2", set: "practice", kind: "practice", file: "11-repeats-and-returns.ts", line: 25,
    key: [
      { what: "custom", fix: ["tool: { customType: string;", "tool: { custom: { name: string }; customType: string;"] },
      { what: "locked", fix: ["locked: string }", "locked: boolean }"] },
    ],
    probe: { ask: "locked", has: "a string", needs: "a boolean" },
  },
  {
    id: "A1", set: "A", kind: "several mismatches", file: "01-order-api.ts", line: 26,
    key: [
      { what: "id", fix: ["  id: string;", "  id: number;"] },
      { what: "status", fix: ['"paid" | "refunded"', '"paid"'] },
      { what: "customer.email", fix: ["email?: string", "email: string"] },
      { what: "customer.address.zip", fix: ["city: string; geo: { lat: number }", "city: string; zip: string; geo: { lat: number }"] },
      { what: "customer.address.geo.lng", fix: ["geo: { lat: number }", "geo: { lat: number; lng: number }"] },
      { what: "items: price", fix: ["price: number | undefined", "price: number"] },
      { what: "items: tags", fix: ["price: number }[];\n  total: number;\n  meta: Record<string, number>", "price: number; tags: string[] }[];\n  total: number;\n  meta: Record<string, number>"] },
      { what: "meta values", fix: ["meta: Record<string, number>", "meta: Record<string, string>"] },
    ],
    probe: { ask: "status", has: 'may be "refunded"', needs: '"open", "paid" or "shipped"' },
  },
  {
    id: "B1", set: "B", kind: "several mismatches", file: "02-zod-vs-api.ts", line: 23,
    key: [
      { what: "id", fix: ["  id: string;", "  id: number;"] },
      { what: "email", fix: ["email?: string", "email: string"] },
      { what: "address.zip", fix: ["street: string; geo: { lat: number }", "street: string; zip: string; geo: { lat: number }"] },
      { what: "address.geo.lng", fix: ["geo: { lat: number }", "geo: { lat: number; lng: number }"] },
      { what: "roles", fix: ["roles: string[]", 'roles: ("admin" | "user")[]'] },
      { what: "createdAt", fix: ["createdAt: string", "createdAt: Date"] },
    ],
    probe: { ask: "roles", has: "any strings", needs: '"admin" or "user"' },
  },
  {
    id: "A2", set: "A", kind: "a union where an object is needed", file: "12-function-arguments.ts", line: 14,
    key: [{ what: "the argument itself", fix: ["export const inPalette = shortcutFor(command.id)", "export const inPalette = shortcutFor({ id: command.id })"] }],
    probe: { ask: "the argument of shortcutFor", has: "a CommandId (one of the names)", needs: "an object with an id that is a CommandId" },
  },
  {
    id: "B2", set: "B", kind: "a union where an object is needed", file: "20-large-union.ts", line: 20,
    key: [{ what: "the argument itself", fix: ["export const inMenu = keysFor(item.name)", "export const inMenu = keysFor({ name: item.name })"] }],
    probe: { ask: "the argument of keysFor", has: "a MenuAction (one of the names)", needs: "an object with a name that is a MenuAction" },
  },
  {
    id: "A3", set: "A", kind: "callbacks", file: "13-callbacks.ts", line: 10, to: 11,
    key: [
      { what: "onRoleChanged: what it returns", fix: ["boolean> }) => {}", "boolean> }) => Promise.resolve()"] },
      { what: "onRoleChanged: event.memberId", fix: ["memberId: number", "memberId: string"] },
      { what: "onRoleChanged: event.changes", fix: ["; changes: Record<string, boolean> }", " }"] },
      { what: "onRemoved: memberId", fix: ["onRemoved: (memberId: string) =>", "onRemoved: (memberId: string | undefined) =>"] },
    ],
    probe: { ask: "memberId in onRoleChanged", has: "the callback accepts a number", needs: "it will be given a string, so it must accept one" },
  },
  {
    id: "B3", set: "B", kind: "callbacks", file: "18-jsx-content.tsx", line: 18,
    key: [
      { what: "title", fix: ["title={font.text}", "title={font.text.label}"] },
      { what: "selected", fix: ['selected="yes"', "selected={true}"] },
      { what: "onHover: id", fix: ["(id: string) => console", "(id: number) => console"] },
    ],
    probe: { ask: "id in onHover", has: "the callback accepts a string", needs: "it will be given a number, so it must accept one" },
  },
];

/** The same text with every comment turned into spaces, so no line or column moves. */
export function withoutComments(source: string, name: string): string {
  const sf = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, name.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const found = new Map<number, number>();
  const visit = (node: ts.Node) => {
    const children = node.getChildren(sf);
    if (!children.length && node.kind !== ts.SyntaxKind.JsxText)
      for (const r of [...(ts.getLeadingCommentRanges(source, node.getFullStart()) ?? []), ...(ts.getTrailingCommentRanges(source, node.getEnd()) ?? [])]) found.set(r.pos, r.end);
    children.forEach(visit);
  };
  visit(sf);
  let out = source;
  for (const [from, to] of found) out = out.slice(0, from) + out.slice(from, to).replace(/[^\n]/g, " ") + out.slice(to);
  return out;
}

export interface Trial {
  participant: number;
  group: number;
  step: number;
  presentation: "TypeScript only" | "TypeTangle";
  scenario: Scenario;
}

/**
 * Four groups: which presentation comes first, crossed with which set goes with it. The next four people get the same
 * four combinations with the scenarios inside each set in reverse, so neither order nor scenario stays with one presentation.
 */
export function schedule(participants: number): Trial[] {
  const of = (set: Scenario["set"]) => SCENARIOS.filter((s) => s.set === set);
  return Array.from({ length: participants }, (_, k) => {
    const group = k % 4;
    const reversed = Math.floor(k / 4) % 2 === 1;
    const presentations: Trial["presentation"][] = group < 2 ? ["TypeScript only", "TypeTangle"] : ["TypeTangle", "TypeScript only"];
    const sets = group % 2 ? (["B", "A"] as const) : (["A", "B"] as const);
    let step = 0;
    return presentations.flatMap((presentation, half) => {
      const scored = reversed ? of(sets[half]!).reverse() : of(sets[half]!);
      return [of("practice")[half]!, ...scored].map((scenario) => ({ participant: k + 1, group: group + 1, step: ++step, presentation, scenario }));
    });
  }).flat();
}

const SCORES = ["seconds", "timed_out", "found", "in_key", "wrongly_named", "has_right", "needs_right", "sides_swapped", "panel_opened", "notes"];
const csv = (cells: (string | number)[]) => cells.map((c) => (/[",\n]/.test(`${c}`) ? `"${`${c}`.replace(/"/g, '""')}"` : c)).join(",");

export function scoreSheet(participants: number): string {
  const rows = schedule(participants).map((t) =>
    csv([t.participant, t.group, t.step, t.presentation, t.scenario.id, t.scenario.file, t.scenario.to ? `${t.scenario.line}-${t.scenario.to}` : t.scenario.line, ...SCORES.map((c) => (c === "in_key" ? t.scenario.key.length : ""))]),
  );
  return [csv(["participant", "group", "step", "presentation", "scenario", "file", "line", ...SCORES]), ...rows].join("\n") + "\n";
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const participants = Number(process.argv[2] ?? 8);
  if (!Number.isInteger(participants) || participants < 4 || participants % 4) throw new Error("participants has to be a multiple of 4, so that every group is the same size");
  const out = path.join(root, "out/usability");
  const sheet = path.join(out, "scores.csv");
  if (fs.existsSync(sheet)) throw new Error(`${sheet} exists already and may hold results: move it first`);
  fs.mkdirSync(path.join(out, "code"), { recursive: true });
  for (const file of new Set(SCENARIOS.map((s) => s.file)))
    fs.writeFileSync(path.join(out, "code", file), withoutComments(fs.readFileSync(path.join(root, "test/fixtures", file), "utf8"), file));
  fs.copyFileSync(path.join(root, "test/fixtures/tsconfig.json"), path.join(out, "code/tsconfig.json"));
  fs.writeFileSync(sheet, scoreSheet(participants));
  console.log(`${path.relative(root, out)}: ${new Set(SCENARIOS.map((s) => s.file)).size} files in code/, scores.csv for ${participants} people`);
}
