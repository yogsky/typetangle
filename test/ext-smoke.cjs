// Loads the REAL bundled extension (dist/extension.cjs) against a fake `vscode` and drives it like VS Code would.
const Module = require("node:module");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert");

const handlers = {}; const reg = { hover: null, lens: null, view: null, commands: {} };
class Position { constructor(line, character) { this.line = line; this.character = character; } }
class Range { constructor(a, b, c, d) { if (typeof a === "number") { this.start = new Position(a, b); this.end = new Position(c, d); } else { this.start = a; this.end = b; } } }
class EventEmitter { constructor() { this.event = () => ({ dispose() {} }); } fire() {} }
const disp = { dispose() {} };
const decorations = [];
const fake = {
  Position, Range, EventEmitter, StatusBarAlignment: { Left: 1 }, ThemeColor: class { constructor(id) { this.id = id; } },
  MarkdownString: class { constructor(v) { this.value = v; } }, Hover: class { constructor(c) { this.contents = c; } },
  CodeLens: class { constructor(range, command) { this.range = range; this.command = command; } },
  window: {
    activeTextEditor: undefined,
    createOutputChannel: () => ({ appendLine() {}, dispose() {} }),
    createStatusBarItem: () => ({ show() { this.shown = true; }, hide() {}, dispose() {} }),
    createTextEditorDecorationType: () => ({ dispose() {} }),
    registerWebviewViewProvider: (id, p) => { reg.view = p; return disp; },
    onDidChangeActiveTextEditor: () => disp, onDidChangeTextEditorSelection: () => disp,
    showTextDocument: () => {},
  },
  workspace: {
    getConfiguration: () => ({ get: (k, d) => (k === "codeLens" ? true : d) }),
    onDidChangeTextDocument: () => disp, onDidSaveTextDocument: () => disp, onDidChangeConfiguration: () => disp,
    createFileSystemWatcher: () => ({ onDidChange: () => disp, dispose() {} }),
    asRelativePath: (u) => path.basename(u.fsPath),
  },
  commands: { registerCommand: (id, fn) => { reg.commands[id] = fn; return disp; }, executeCommand: () => {} },
  languages: { registerHoverProvider: (_l, p) => { reg.hover = p; return disp; }, registerCodeLensProvider: (_l, p) => { reg.lens = p; return disp; } },
};
const realLoad = Module._load;
Module._load = function (request, ...rest) { return request === "vscode" ? fake : realLoad.call(this, request, ...rest); };

function makeDoc(file) {
  const text = fs.readFileSync(file, "utf8");
  const starts = [0]; for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1);
  const positionAt = (o) => { let l = 0; while (l + 1 < starts.length && starts[l + 1] <= o) l++; return new Position(l, o - starts[l]); };
  return {
    fileName: file, languageId: file.endsWith("x") ? "typescriptreact" : "typescript", uri: { scheme: "file", fsPath: file, toString: () => "file://" + file },
    getText: () => text, positionAt, offsetAt: (p) => starts[p.line] + p.character,
    lineAt: (l) => { const s = starts[l]; const e = (starts[l + 1] ?? text.length + 1) - 1; return { text: text.slice(s, e), range: new Range(new Position(l, 0), new Position(l, e - s)) }; },
  };
}

(async () => {
  const dir = path.resolve(__dirname, "../examples");
  const doc = makeDoc(path.join(dir, "01-order-api.ts"));
  const editor = { document: doc, selection: { active: new Position(25, 14) }, setDecorations: (_t, d) => decorations.push(d) };
  fake.window.activeTextEditor = editor;
  require("../dist/extension.cjs").activate({ subscriptions: [], extensionPath: path.resolve(__dirname, "..") });
  await new Promise((r) => setTimeout(r, 2500));

  const hover = reg.hover.provideHover(doc, new Position(25, 14)); // on `order`, where TypeScript puts the squiggle
  assert(hover, "hover should exist on the error range");
  assert(/8 differences/.test(hover.contents.value) && /address\.geo\.lng/.test(hover.contents.value), "hover lists the problems");
  assert(!reg.hover.provideHover(doc, new Position(2, 4)), "no hover away from errors");

  const lenses = reg.lens.provideCodeLenses(doc);
  assert.strictEqual(lenses.length, 1); assert(/8 differences/.test(lenses[0].command.title));

  const last = decorations.at(-1);
  assert(last && last.length === 1 && /8 differences/.test(last[0].renderOptions.after.contentText), "inline ghost text");

  let html = ""; const view = { webview: { options: {}, onDidReceiveMessage: () => disp, set html(v) { html = v; }, get html() { return html; } } };
  reg.view.resolveWebviewView(view);
  assert(/class="card active"/.test(html) && /customer\.address\.zip/.test(html.replace(/<wbr>/g, "")), "panel renders the active card");
  fs.writeFileSync("/tmp/panel-from-extension.html", html);
  console.log("extension smoke test: OK  (hover, CodeLens, inline text, panel all produced from the real bundle)");
  console.log("inline:", last[0].renderOptions.after.contentText.trim());
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
