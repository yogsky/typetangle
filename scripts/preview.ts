// Renders what the extension shows, from REAL TypeTangle output, as a VS Code-like HTML page.
// It is a faithful mock of the layout, not a screenshot of VS Code itself.
import fs from "node:fs";
import path from "node:path";
import { Session } from "../src/session.ts";
import { marked } from "marked";
import { readFileSync } from "node:fs";
/** The real hover renders $(name) as a codicon; the preview inlines the same SVGs. */
const codicons = (h: string) => h.replace(/\$\((error|add|warning|arrow-swap)\)/g, (_m, n) => readFileSync(`node_modules/@vscode/codicons/src/icons/${n}.svg`, "utf8").replace("<svg ", '<svg style="vertical-align:-2px" ').replace(/width="16" height="16"/, 'width="14" height="14"'));
import { hoverMarkdown, inlineText, headline, panelHtml, clipType, clipPath, displayPath, paramOf, matchedPhrase, noteOf } from "../src/render.ts";
import type { Explained } from "../src/explain.ts";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const root = path.resolve(import.meta.dirname, "../examples");

function highlight(line: string) {
  return line.replace(/(\/\/.*$)|("(?:[^"\\]|\\.)*")|\b(export|const|interface|type|declare|import|from|function)\b|([^"\/]+|.)/g, (_m, c, str, kw, other) =>
    c ? `<span class="c">${esc(c)}</span>` : str ? `<span class="s">${esc(str)}</span>` : kw ? `<span class="k">${kw}</span>` : esc(other ?? ""),
  );
}

export function scene(file: string, which: number, opts: { hover: boolean; out: string; before?: number; after?: number; width?: number; focus?: string; bare?: boolean }) {
  const abs = path.join(root, file);
  const e: Explained = new Session().explain(abs)[which]!;
  const all = new Session().explain(abs);
  const text = fs.readFileSync(abs, "utf8");
  const lines = text.split("\n");
  const sf = e.line - 1;
  const from = Math.max(0, sf - (opts.before ?? 6));
  const to = Math.min(lines.length, sf + (opts.after ?? 3));
  // squiggle range inside the error line
  const lineStart = text.split("\n").slice(0, sf).join("\n").length + (sf ? 1 : 0);
  const col0 = e.start - lineStart;
  const col1 = Math.min(lines[sf]!.length, col0 + e.length);
  const code = lines
    .slice(from, to)
    .map((l, i) => {
      const n = from + i;
      let body = highlight(l);
      if (n === sf) {
        body = `${highlight(l.slice(0, col0))}<span class="sq">${highlight(l.slice(col0, col1))}</span>${highlight(l.slice(col1))}`;
      }
      const lens = n === sf ? `<div class="lens"><span class="ln"></span><a>🔍 TypeTangle: ${headline(e)}</a></div>` : "";
      return `${lens}<div class="row${n === sf ? " err" : ""}"><span class="ln">${n + 1}</span><span class="code">${body || "&nbsp;"}</span></div>`;
    })
    .join("");
  const col = { rename: ["✎", "#cca700"], "wrong-type": ["✖", "#f48771"], missing: ["✚", "#75beff"], "maybe-undefined": ["⚠", "#cca700"], "unknown-prop": ["⚠", "#cca700"] } as const;
  const c = (t: string) => `<code>${esc(clipType(t))}</code>`;
  const shown = e.result.issues.slice(0, 10);
  const rows = shown
    .map((i) => {
      const [ch, color] = col[i.kind];
      const where = `<b><code>${esc(clipPath(displayPath(i)))}</code></b>`;
      const note = noteOf(i) ? ` — <i>${esc(noteOf(i)!)}</i>` : "";
      const param = paramOf(i);
      const body =
        param ? `${where} takes ${c(`${param.name}: ${i.expected}`)}, but is called with ${c(i.actual ?? "?")}` :
        i.kind === "rename" ? `${where} possible typo — rename to ${c(i.expected)}? (${c(i.actual ?? "?")})` :
        i.kind === "missing" ? `${where} is missing — expected ${c(i.expected)}` :
        i.kind === "maybe-undefined" ? `${where} may be <code>undefined</code> — expected ${c(i.expected)}` :
        i.kind === "unknown-prop" ? `${where} ${i.expected === "{…}" ? "is not expected here" : `is not a property of ${c(i.expected)}`}` :
        `${where} ${c(i.actual ?? "?")} → ${c(i.expected)}`;
      const long = clipPath(displayPath(i)).length > 38;
      return `<div class="hl"><span style="color:${color}">${ch}</span> ${long ? body.replace(/^(<b>.*?<\/b>) /, "$1<br><span class='ind'></span>") : body}${note}</div>`;
    })
    .join("") + (e.result.issues.length > 10 ? `<div class="hl more"><i>+${e.result.issues.length - 10} more</i> · <a>Open all in the TypeTangle panel</a></div>` : "");
  const native = esc(e.native.split("\n").slice(0, 3).map((l) => (l.length > 150 ? l.slice(0, 150) + "…" : l)).join("\n"));
  const hover = opts.hover
    ? `<div class="hover"><div class="diag"><pre>${native}</pre><span class="src">ts(${e.code})</span></div><div class="td md">${codicons(marked.parse(hoverMarkdown(e, opts.focus ? text.indexOf(opts.focus) + 1 : undefined), { breaks: false, async: false }) as string)}</div></div>`
    : "";
  const items = all.map((x, index) => ({ explained: x, codeLine: lines[x.line - 1] ?? "", active: x === e, index, lineAt: (loc: { start: number }) => text.slice(0, loc.start).split("\n").length }));
  const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#181818;font:13px -apple-system,system-ui,sans-serif;color:#ccc}
.win{width:${opts.width ?? 1180}px;margin:0 auto;background:#1f1f1f;border:1px solid #333}
.tabs{background:#181818;display:flex;font-size:12px}.tab{padding:7px 14px;border-right:1px solid #2b2b2b;color:#999}.tab.on{background:#1f1f1f;color:#fff;border-top:1px solid #4daafc}
.ed{position:relative;padding:8px 0 150px;font:12.5px/20px Menlo,Consolas,monospace}
.row{display:flex;height:20px}.ln{display:inline-block;width:54px;text-align:right;padding-right:18px;color:#6e7681;flex:none}.code{white-space:pre;color:#d4d4d4}
.row.err{background:#2a1f1f}.lens{height:18px;font:11px/18px -apple-system,system-ui,sans-serif;display:flex}.lens a{color:#8b8b8b}
.k{color:#569cd6}.s{color:#ce9178}.c{color:#6a9955}
.sq{background:linear-gradient(135deg,transparent 60%,#f14c4c 60%,#f14c4c 80%,transparent 80%) 0 100%/6px 3px repeat-x;padding-bottom:2px}
.ghost{color:#7d7d7d;font-style:italic}
.hover{position:absolute;left:150px;top:var(--ht,215px);width:900px;background:#252526;border:1px solid #454545;box-shadow:0 4px 14px #000a;border-radius:4px;font:12px/1.5 -apple-system,system-ui,sans-serif;z-index:5}
.hover pre{margin:0;white-space:pre-wrap;font:12px/1.45 Menlo,monospace;color:#ddd}.diag{padding:8px 12px;border-bottom:1px solid #454545;display:flex;justify-content:space-between;gap:12px}.src{color:#8b8b8b;white-space:nowrap}
.hls{margin-top:6px}.hl{padding:2px 0;line-height:1.55}.hl>span:first-child{display:inline-block;width:1.3em;font-weight:700}.ind{display:inline-block;width:1.3em}.more{color:#8b8b8b}.more a{color:#4daafc}.td{padding:6px 12px}.md p{margin:3px 0}.md a{color:#4daafc;text-decoration:none}.md em{color:#9a9a9a}.td table{border-collapse:collapse;margin-top:6px;width:100%}.td td{padding:3px 10px 3px 0;border-top:1px solid #333;vertical-align:top}
.pill{font-size:11px;border-radius:9px;padding:1px 8px;background:#5a1d1d;color:#f48771;white-space:nowrap}.p-missing{background:#1c3a52;color:#6cb6ff}.p-maybe-undefined,.p-unknown-prop{background:#4a3b0a;color:#e5c07b}
.pth{font-family:Menlo,monospace;font-size:11.5px;white-space:nowrap;padding-right:18px}code{font-family:Menlo,monospace;font-size:11.5px;color:#e6e6e6}i{color:#8b8b8b}
.ptabs{display:flex;gap:18px;padding:6px 14px;border-top:1px solid #333;border-bottom:1px solid #2b2b2b;font-size:11px;color:#999;text-transform:uppercase;background:#181818}.ptabs .on{color:#fff;border-bottom:1px solid #4daafc}
.panel{background:#181818;max-height:640px;overflow:hidden}
.status{background:#007acc;color:#fff;font-size:12px;padding:3px 10px;display:flex;gap:16px}
</style>
<div class="win"><div class="tabs"><div class="tab on">${esc(file)}</div></div>
<div class="ed">${code}${hover}</div>
${opts.bare ? `<div class="ed" style="min-height:${opts.hover ? 120 : 0}px"></div>` : `<div class="ptabs"><span>Problems</span><span>Output</span><span>Terminal</span><span class="on">TypeTangle</span></div>
<div class="panel">${panelHtml(items, file)}</div>`}
<div class="status"><span>🔍 TypeTangle: ${all.length} explained</span><span>TypeScript</span></div></div>`;
  fs.writeFileSync(opts.out, html);
}

scene("01-order-api.ts", 0, { hover: true, out: "/tmp/ui-hover.html", bare: true, before: 4, after: 1 });
scene("04-action-union.ts", 0, { hover: false, out: "/tmp/ui-panel.html", before: 3, after: 3 });
scene("03-react-props.tsx", 0, { hover: true, out: "/tmp/ui-react.html", before: 5, after: 2, focus: "variant=" });
scene("07-long-text.ts", 0, { hover: true, out: "/tmp/ui-long.html", before: 3, after: 1 });
scene("07-long-text.ts", 0, { hover: false, out: "/tmp/ui-narrow.html", before: 2, after: 0, width: 560 });
scene("06-big-config.ts", 0, { hover: true, out: "/tmp/ui-config.html", before: 3, after: 1, focus: "sampleRate: \"0.1\"" });
scene("02-zod-vs-api.ts", 0, { hover: true, out: "/tmp/ui-zod.html", bare: true, before: 3, after: 1 });
scene("04-action-union.ts", 0, { hover: true, out: "/tmp/ui-union.html", bare: true, before: 3, after: 1 });
scene("05-form-control.tsx", 0, { hover: true, out: "/tmp/ui-form.html", bare: true, before: 5, after: 1 });
console.log("ok");
