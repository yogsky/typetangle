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
const settings = {};
const messages = [];
const opened = [];
let clipboard = "";
let jumps = 0;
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
    showInformationMessage: (m) => { messages.push(m); }, setStatusBarMessage: (m) => { messages.push(m); },
    showTextDocument: () => { jumps++; },
  },
  workspace: {
    getConfiguration: () => ({ get: (k, d) => (k in settings ? settings[k] : d) }),
    onDidChangeTextDocument: (f) => { handlers.change = f; return disp; }, onDidSaveTextDocument: () => disp, onDidCloseTextDocument: (f) => { handlers.close = f; return disp; }, onDidChangeConfiguration: () => disp,
    createFileSystemWatcher: () => ({ onDidChange: () => disp, dispose() {} }),
    openTextDocument: async () => { throw new Error("goto should not run in this test"); },
    asRelativePath: (u) => path.basename(u.fsPath),
  },
  commands: { registerCommand: (id, fn) => { reg.commands[id] = fn; return disp; }, executeCommand: () => {} },
  env: { clipboard: { writeText: async (t) => { clipboard = t; } }, openExternal: async (u) => { opened.push(u); } },
  Uri: { parse: (s) => s, file: (s) => s },
  languages: { registerHoverProvider: (_l, p) => { reg.hover = p; return disp; }, registerCodeLensProvider: (_l, p) => { reg.lens = p; return disp; } },
};
const realLoad = Module._load;
Module._load = function (request, ...rest) { return request === "vscode" ? fake : realLoad.call(this, request, ...rest); };

function makeDoc(file) {
  const text = fs.readFileSync(file, "utf8");
  const starts = [0]; for (let i = 0; i < text.length; i++) if (text[i] === "\n") starts.push(i + 1);
  const positionAt = (o) => { let l = 0; while (l + 1 < starts.length && starts[l + 1] <= o) l++; return new Position(l, o - starts[l]); };
  return {
    version: 1, isDirty: false,
    fileName: file, languageId: file.endsWith("x") ? "typescriptreact" : "typescript", uri: { scheme: "file", fsPath: file, toString: () => "file://" + file },
    getText: () => text, positionAt, offsetAt: (p) => starts[p.line] + p.character,
    lineAt: (l) => { const s = starts[l]; const e = (starts[l + 1] ?? text.length + 1) - 1; return { text: text.slice(s, e), range: new Range(new Position(l, 0), new Position(l, e - s)) }; },
  };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** What a person reads: tags, markdown emphasis and link targets removed. */
const visible = (s) => s.replace(/<[^>]*>/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*/g, "").replace(/&#(\d+);/g, (_m, c) => String.fromCharCode(c));

(async () => {
  const dir = path.resolve(__dirname, "../examples");
  const doc = makeDoc(path.join(dir, "01-order-api.ts"));
  const editor = { document: doc, selection: { active: new Position(25, 14) }, setDecorations: (_t, d) => decorations.push(d) };
  fake.window.activeTextEditor = editor;
  require("../dist/extension.cjs").activate({ subscriptions: [], extensionPath: path.resolve(__dirname, ".."), extension: { packageJSON: require("../package.json") } });
  await sleep(2500);

  // Defaults: hover and panel only. No end-of-line text, no CodeLens.
  const at = new Position(25, 14); // on `order`, where TypeScript puts the squiggle
  const hover = reg.hover.provideHover(doc, at);
  assert(hover, "hover should exist on the error range");
  const text = visible(hover.contents.value);
  assert(/8 differences/.test(text), "hover counts the problems");
  for (const p of ["id", "status", "customer.email", "customer.address.zip", "customer.address.geo.lng", "items[].price", "items[].tags", "meta[key]"]) assert(text.includes(p), `hover lists ${p}`);
  assert(!reg.hover.provideHover(doc, new Position(2, 4)), "no hover away from errors");
  assert.strictEqual(reg.lens.provideCodeLenses(doc).length, 0, "CodeLens is off by default");
  assert.strictEqual(decorations.at(-1).length, 0, "inline text is off by default");

  let html = ""; let post;
  const view = { webview: { options: {}, onDidReceiveMessage: (f) => { post = f; return disp; }, set html(v) { html = v; }, get html() { return html; } } };
  reg.view.resolveWebviewView(view);
  assert(/class="card active"/.test(html) && visible(html).includes("customer.address.zip"), "panel renders the active card");
  assert(/<button type="button" class="jump"/.test(html) && /<button type="button" class="goto"/.test(html), "panel navigation is made of buttons");
  assert(!/<a [^>]*class="(goto|jump)/.test(html), "no href-less links");
  const gen = () => Number(/gen: (\d+)/.exec(html)[1]);
  const oldGen = gen();
  post({ gen: oldGen, line: 25 }); assert.strictEqual(jumps, 1, "a current panel click jumps");

  // Report a problem: the report goes to the clipboard, never into the URL.
  await reg.commands["typetangle.reportIssue"](doc.fileName, doc.offsetAt(new Position(25, 13)));
  assert(clipboard.includes("customer.address.zip") && clipboard.includes("TypeScript says"), "full report is on the clipboard");
  assert.strictEqual(opened.length, 1);
  const url = decodeURIComponent(opened[0]);
  for (const secret of ["customer", "apiResponse", "refunded", "Order", "not assignable"]) assert(!url.includes(secret), `URL must not contain ${secret}`);
  assert(messages.some((m) => /clipboard/.test(m)), "person is told what happened");

  // Edit: nothing from before the edit is shown or acted on until the re-check lands.
  const original = doc.getText();
  doc.getText = () => original.replace('id: string', 'id: number'); doc.version = 2; doc.isDirty = true;
  handlers.change({ document: doc, contentChanges: [{}] });
  assert(!reg.hover.provideHover(doc, at), "no stale hover while typing");
  assert(/re-checking/.test(html), "panel says it is re-checking");
  assert.strictEqual(reg.lens.provideCodeLenses(doc).length, 0);
  clipboard = ""; await reg.commands["typetangle.copyReport"](doc.fileName, doc.offsetAt(new Position(25, 13)));
  assert.strictEqual(clipboard, "", "no stale report can be copied");
  post({ gen: oldGen, line: 25 }); assert.strictEqual(jumps, 1, "a click on an outdated panel does nothing");
  await sleep(2000);
  assert(/7 differences/.test(visible(reg.hover.provideHover(doc, at).contents.value)), "re-checked against the edited text");

  post({ gen: oldGen, line: 25 }); assert.strictEqual(jumps, 1, "still ignored after the re-check");

  // Close without saving: the unsaved text is forgotten and the disk is the truth again.
  doc.getText = () => original; doc.version = 3; doc.isDirty = false;
  handlers.close(doc);
  assert(!reg.hover.provideHover(doc, at), "closed document has no results");
  await sleep(2000);
  assert(/8 differences/.test(visible(reg.hover.provideHover(doc, at).contents.value)), "back to what is on disk");

  // A dependency with unsaved changes, then closed without saving, must stop affecting other files.
  const tmp = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "tt-smoke-"));
  fs.writeFileSync(path.join(tmp, "dep.ts"), "export type T = { a: number; b: number };\n");
  fs.writeFileSync(path.join(tmp, "main.ts"), 'import type { T } from "./dep";\nexport const o: T = { a: 1, b: 2 };\n');
  const main = makeDoc(path.join(tmp, "main.ts")); const dep = makeDoc(path.join(tmp, "dep.ts"));
  const onO = new Position(1, 22); // on `a`, where TypeScript reports
  fake.window.activeTextEditor = { document: main, selection: { active: onO }, setDecorations() {} };
  dep.getText = () => "export type T = { a: string; b: string };\n"; dep.version = 2; dep.isDirty = true;
  handlers.change({ document: dep, contentChanges: [{}] });
  await sleep(2000);
  assert(reg.hover.provideHover(main, onO), "unsaved dependency text is used while it is open");
  handlers.close(dep);
  await sleep(2000);
  assert(!reg.hover.provideHover(main, onO), "discarded dependency text no longer causes errors");
  fs.rmSync(tmp, { recursive: true, force: true });
  fake.window.activeTextEditor = editor;

  // Opt-in surfaces.
  settings.codeLens = true; settings.inline = true;
  handlers.change({ document: doc, contentChanges: [{}] });
  await sleep(2000);
  const lenses = reg.lens.provideCodeLenses(doc);
  assert.strictEqual(lenses.length, 1); assert(/8 differences/.test(lenses[0].command.title));
  const last = decorations.at(-1);
  assert(last.length === 1 && /8 differences/.test(last[0].renderOptions.after.contentText), "inline text when enabled");

  console.log("extension smoke test: OK  (hover, panel, report privacy, stale results, close, opt-in surfaces)");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
