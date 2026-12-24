// Builds the neon before/after demo page from REAL output (scripts/make-gif.py screenshots it into the GIF).
import fs from "node:fs";
import path from "node:path";
import { Session } from "../src/session.ts";
import { displayPath, hoverMarkdown, iconSvg, panelHtml } from "../src/render.ts";
import { marked } from "marked";
import ts from "typescript";

const file = process.argv[2] ?? "ProfileForm.tsx";
const abs = path.resolve(import.meta.dirname, "../examples", file);
const all = new Session().explain(abs);
const e = all[0]!;
const text = fs.readFileSync(abs, "utf8");
const lines = text.split("\n");
const sf = e.line - 1;
const before = Number(process.argv[3] ?? 2);
const markers = process.argv[4] === "markers";
const from = Math.max(0, sf - before);
const slice = lines.slice(from, sf + 1);
const lineStart = lines.slice(0, sf).join("\n").length + 1;
const col0 = e.start - lineStart;
const col1 = Math.min(lines[sf]!.length, col0 + e.length);
const rawRoot = e.result.issues[0]!.path.split(".")[0]!;
const root = rawRoot.replace(/<.*>/, "");
const issues = e.result.issues.map((i) => {
  const shown = displayPath(i).replace(rawRoot + ".", "");
  const seg = shown.split(/[.[]/)[0]!;
  const line = !markers ? -1 : slice.findIndex((l) => new RegExp(`^\\s*${seg}\\s*:`).test(l));
  return { kind: i.kind, path: shown, actual: i.actual ?? "", expected: i.expected, line };
});
// The "after" popup and the panel are the extension's own output, so the picture cannot drift from the product.
/** The real hover renders $(name) as a codicon; the panel's own icons are the same shapes. */
const KIND = { error: "wrong-type", add: "missing", warning: "maybe-undefined", "arrow-swap": "rename", remove: "unknown-prop", "circle-slash": "no-property" } as const;
const codicon = (h: string) => h.replace(/\$\((error|add|warning|arrow-swap|remove|circle-slash)\)/g, (_m, n: keyof typeof KIND) => iconSvg(KIND[n]).replace("<svg ", '<svg style="vertical-align:-2px" '));
const hover = codicon(marked.parse(hoverMarkdown(e) ?? "", { async: false }) as string);
const icon = `data:image/svg+xml;base64,${fs.readFileSync(path.resolve(import.meta.dirname, "../media/icon.svg")).toString("base64")}`;

/** The second scene: one file's errors in VS Code's Problems list, then the same errors in the TypeTangle panel. */
function listScene(file: string) {
  const abs = path.resolve(import.meta.dirname, "../examples", file);
  const text = fs.readFileSync(abs, "utf8");
  const config = path.resolve(import.meta.dirname, "../examples/tsconfig.json");
  const { options } = ts.parseJsonConfigFileContent(ts.readConfigFile(config, ts.sys.readFile).config, ts.sys, path.dirname(config));
  const program = ts.createProgram([abs], options);
  const at = (d: ts.DiagnosticRelatedInformation) => {
    const { line, character } = d.file!.getLineAndCharacterOfPosition(d.start!);
    return `[Ln ${line + 1}, Col ${character + 1}]`;
  };
  const say = (d: ts.DiagnosticRelatedInformation) => ts.flattenDiagnosticMessageText(d.messageText, "\n");
  const problems = program.getSemanticDiagnostics(program.getSourceFile(abs)).map((d) => ({
    message: say(d), code: d.code, at: at(d), related: (d.relatedInformation ?? []).map((r) => ({ file: path.basename(r.file!.fileName), at: at(r), message: say(r) })),
  }));
  const all = new Session().explain(abs);
  const e = all[0]!;
  const panel = panelHtml(all.map((explained, index) => ({ explained, index, codeLine: "", active: false, lineAt: (loc: { start: number }) => text.slice(0, loc.start).split("\n").length })), file);
  const mismatches = all.reduce((n, x) => n + x.result.issues.length, 0);
  // The labels say "the same errors", so they have to be.
  if (mismatches !== problems.length) throw new Error(`${file}: ${problems.length} errors but ${mismatches} mismatches`);
  const col0 = text.split("\n")[e.line - 1]!.length - text.slice(e.start).split("\n")[0]!.length;
  return { file, lines: text.split("\n").slice(e.line - 3, e.line), first: e.line - 3, errIdx: 2, col0, col1: col0 + e.length, problems, panel, issues: [], native: "" };
}
const data = {
  hover, icon,
  file, lines: slice, first: from, errIdx: sf - from, col0, col1, code: e.code, root,
  native: e.native,
  issues, nExplained: all.length,
  list: listScene("06-big-config.ts"),
};
const html = fs.readFileSync(path.resolve(import.meta.dirname, "gif-template.html"), "utf8").replace("/*DATA*/null", JSON.stringify(data));
fs.mkdirSync("out", { recursive: true });
fs.writeFileSync("out/gif.html", html);
console.log("ok", issues.map((i) => `${i.path}@${i.line}`).join(" "));
