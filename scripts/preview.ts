// Renders what the extension shows, from REAL TypeTangle output, as a VS Code-like HTML page.
// It is a faithful mock of the layout, not a screenshot of VS Code itself.
import fs from "node:fs";
import path from "node:path";
import { Session } from "../src/session.ts";
import { marked } from "marked";
/** The real hover renders $(name) as a codicon; the panel's own icons are the same shapes. */
const KIND = { error: "wrong-type", add: "missing", warning: "maybe-undefined", "arrow-swap": "rename", remove: "unknown-prop", "circle-slash": "no-property" } as const;
const codicons = (h: string) => h.replace(/\$\((error|add|warning|arrow-swap|remove|circle-slash)\)/g, (_m, n: keyof typeof KIND) => iconSvg(KIND[n]).replace("<svg ", '<svg style="vertical-align:-2px" '));
import { hoverMarkdown, iconSvg, panelHtml } from "../src/render.ts";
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
      return `<div class="row${n === sf ? " err" : ""}"><span class="ln">${n + 1}</span><span class="code">${body || "&nbsp;"}</span></div>`;
    })
    .join("");
  const native = esc(e.native.split("\n").slice(0, 3).map((l) => (l.length > 150 ? l.slice(0, 150) + "…" : l)).join("\n"));
  const hover = opts.hover
    ? `<div class="hover"><div class="diag"><pre>${native}</pre><span class="src">ts(${e.code})</span></div><div class="td md">${codicons(marked.parse(hoverMarkdown(e, opts.focus ? text.indexOf(opts.focus) + 1 : undefined) ?? "", { breaks: false, async: false }) as string)}</div></div>`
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
.panel{display:block;width:100%;border:0;background:#181818}
.status{background:#007acc;color:#fff;font-size:12px;padding:3px 10px;display:flex;gap:16px}
</style>
<div class="win"><div class="tabs"><div class="tab on">${esc(file)}</div></div>
<div class="ed">${code}${hover}</div>
${opts.bare ? `<div class="ed" style="min-height:${opts.hover ? 120 : 0}px"></div>` : `<div class="ptabs"><span>Problems</span><span>Output</span><span>Terminal</span><span class="on">TypeTangle</span></div>
<iframe class="panel" onload="this.style.height=this.contentDocument.documentElement.scrollHeight+'px'" srcdoc="${esc(panelHtml(items, file)).replace(/"/g, "&quot;")}"></iframe>`}
<div class="status"><span>🔍 TypeTangle: ${all.length} error${all.length === 1 ? "" : "s"} explained</span><span>TypeScript</span></div></div>`;
  fs.writeFileSync(opts.out, html);
}

const out = path.resolve(import.meta.dirname, "../out");
fs.mkdirSync(out, { recursive: true });
scene("08-product-page.tsx", 0, { hover: true, out: `${out}/ui-hover.html`, bare: true, before: 4, after: 1 });
scene("04-cart-actions.tsx", 0, { hover: false, out: `${out}/ui-panel.html`, before: 3, after: 3 });
scene("03-button-props.tsx", 0, { hover: true, out: `${out}/ui-react.html`, before: 5, after: 2, focus: "variant=" });
scene("14-saved-settings.ts", 0, { hover: true, out: `${out}/ui-long.html`, before: 3, after: 1 });
scene("14-saved-settings.ts", 0, { hover: false, out: `${out}/ui-narrow.html`, before: 2, after: 0, width: 560 });
scene("06-app-config.ts", 0, { hover: true, out: `${out}/ui-config.html`, before: 3, after: 1, focus: "sampleRate: \"0.1\"" });
scene("02-zod-profile.ts", 0, { hover: true, out: `${out}/ui-zod.html`, bare: true, before: 3, after: 1 });
scene("04-cart-actions.tsx", 0, { hover: true, out: `${out}/ui-union.html`, bare: true, before: 3, after: 1 });
scene("05-profile-form.tsx", 0, { hover: true, out: `${out}/ui-form.html`, bare: true, before: 5, after: 1 });
console.log("ok");
