// Prints what the hover, the panel and the copied report say, as plain text: npm run show -- examples/09-union-mismatch.ts
// The quick way to review wording, order and grouping without opening VS Code.
import fs from "node:fs";
import path from "node:path";
import { formatReport } from "../src/explain.ts";
import { hoverMarkdown, panelHtml } from "../src/render.ts";
import { Session } from "../src/session.ts";

const decode = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&(?:ensp|nbsp);/g, " ").replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(+n)).replace(/&amp;/g, "&");
const hoverText = (md: string) => decode(md.replace(/\]\(command:[^)]*\)/g, "]").replace(/<br>/g, " / ").replace(/<\/?(span|b|br)\b[^>]*>/g, "")).replace(/^\|[:|-]+\|\n/gm, "");
const panelText = (html: string) =>
  decode(
    html
      .replace(/<style[\s\S]*?<\/style>|<wbr>|<svg[\s\S]*?<\/svg>/g, "")
      .replace(/<div class="all"[^>]* hidden>[\s\S]*?<\/div>/g, " [folded]")
      .replace(/<details(?![^>]* open)[^>]*><summary>([\s\S]*?)<\/summary>[\s\S]*?<\/details>/g, "> $1\n")
      .replace(/<\/(li|h2|h3|header|dd|div|summary|p)>/g, "\n")
      .replace(/<[^>]+>/g, " "),
  ).replace(/[ \t]+/g, " ").replace(/(\n ?)+/g, "\n");

const session = new Session();
for (const arg of process.argv.slice(2)) {
  const file = path.resolve(arg);
  const source = fs.readFileSync(file, "utf8");
  const lineAt = (loc: { start: number }) => source.slice(0, loc.start).split("\n").length;
  const list = session.explain(file);
  console.log(`\n===== ${arg}: ${list.length} explained`);
  for (const e of list) {
    // Each squiggle has a hover of its own; the ones that say the same are listed together.
    const said = new Map<string, number[]>();
    for (const r of e.ranges) {
      const md = hoverMarkdown(e, r.start);
      // TypeScript's message first, as in the popup: the two are read together.
      const native = r.native.length > 400 ? `${r.native.slice(0, 400)}… (${r.native.length} characters)` : r.native;
      const text = `${native.replace(/^/gm, "  | ")}\n${md === undefined ? "(no hover)" : hoverText(md)}`;
      said.set(text, [...new Set([...(said.get(text) ?? []), lineAt(r)])]);
    }
    for (const [text, lines] of said) console.log(`\n--- hover, line ${lines.join(", ")}, TS${e.code}\n${text}`);
  }
  console.log(`\n--- panel${panelText(panelHtml(list.map((explained, index) => ({ explained, codeLine: source.split("\n")[explained.line - 1] ?? "", active: false, index, lineAt })), path.basename(file)))}`);
  for (const e of list) console.log(`--- report\n${formatReport(e)}\n`);
}
