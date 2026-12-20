// Builds the neon before/after demo page from REAL output (scripts/make-gif.py screenshots it into the GIF).
import fs from "node:fs";
import path from "node:path";
import { Session } from "../src/session.ts";
import { headline, inlineText, displayPath } from "../src/render.ts";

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
const clip = (l: string) => (l.length > 150 ? l.slice(0, 150) + "…" : l);
const data = {
  file, lines: slice, first: from, errIdx: sf - from, col0, col1, code: e.code, root,
  ghost: inlineText(e), headline: headline(e).replace(/<[^>]+>/g, ""),
  native: e.native, nativeShort: e.native.split("\n").slice(0, 3).map(clip).join("\n"),
  issues, nExplained: all.length,
};
const html = fs.readFileSync(path.resolve(import.meta.dirname, "gif-template.html"), "utf8").replace("/*DATA*/null", JSON.stringify(data));
fs.writeFileSync("/tmp/gif.html", html);
console.log("ok", issues.map((i) => `${i.path}@${i.line}`).join(" "));
