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
let statusItem;
let languageItem;
const commandsRun = [];
const globals = new Map();
const storage = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "tt-storage-"));
const prompts = [];
let answer; // what the person clicks in the next notification that has buttons
let diagnostics = []; // what the editor itself underlines
let jumps = 0;
const fake = {
  Position, Range, EventEmitter, StatusBarAlignment: { Left: 1 }, ThemeColor: class { constructor(id) { this.id = id; } },
  MarkdownString: class { constructor(v) { this.value = v; } }, Hover: class { constructor(c) { this.contents = c; } },
  CodeLens: class { constructor(range, command) { this.range = range; this.command = command; } },
  window: {
    activeTextEditor: undefined,
    state: { focused: true }, onDidChangeWindowState: (f) => { handlers.focus = f; return disp; },
    createOutputChannel: () => ({ appendLine() {}, dispose() {} }),
    createStatusBarItem: () => (statusItem = { show() { this.shown = true; }, hide() { this.shown = false; }, dispose() {} }),
    createTextEditorDecorationType: () => ({ dispose() {} }),
    registerWebviewViewProvider: (id, p) => { reg.view = p; return disp; },
    onDidChangeActiveTextEditor: (f) => { handlers.active = f; return disp; }, onDidChangeTextEditorSelection: (f) => { handlers.selection = f; return disp; },
    showInformationMessage: (m, ...items) => { messages.push(m); if (!items.length) return Promise.resolve(undefined); prompts.push(m); return Promise.resolve(answer); }, setStatusBarMessage: (m) => { messages.push(m); },
    showTextDocument: async (d) => { jumps++; fake.window.activeTextEditor = { document: d, selection: { active: new Position(17, 14) }, setDecorations() {} }; handlers.active(fake.window.activeTextEditor); },
  },
  workspace: {
    getConfiguration: () => ({ get: (k, d) => (k in settings ? settings[k] : d) }),
    onDidChangeTextDocument: (f) => { handlers.change = f; return disp; }, onDidSaveTextDocument: () => disp, onDidCloseTextDocument: (f) => { handlers.close = f; return disp; }, onDidChangeConfiguration: () => disp,
    createFileSystemWatcher: () => ({ onDidChange: () => disp, onDidCreate: () => disp, onDidDelete: () => disp, dispose() {} }),
    textDocuments: [],
    openTextDocument: async (u) => { if (u === fake.workspace.gone) throw new Error("no such file"); const open = fake.workspace.textDocuments.find((d) => d.fileName === u); assert(open || u.startsWith(storage), "only the scratch example is opened: " + u); return open ?? makeDoc(u); },
    asRelativePath: (u) => path.basename(u.fsPath),
  },
  commands: { registerCommand: (id, fn) => { reg.commands[id] = fn; return disp; }, executeCommand: (id, ...args) => { commandsRun.push(id); return id === "typetangle.showPanel" ? reg.commands[id](...args) : undefined; } },
  env: { clipboard: { writeText: async (t) => { clipboard = t; } }, openExternal: async (u) => { opened.push(u); } },
  Uri: { parse: (s) => s, file: (s) => s },
  CodeAction: class { constructor(title, kind) { this.title = title; this.kind = kind; } },
  CodeActionKind: { QuickFix: "quickfix" },
  languages: { getDiagnostics: () => diagnostics, onDidChangeDiagnostics: (f) => { handlers.diagnostics = f; return disp; }, registerCodeActionsProvider: (_l, p, meta) => { reg.actions = p; reg.actionKinds = meta.providedCodeActionKinds; return disp; }, registerHoverProvider: (_l, p) => { reg.hover = p; return disp; }, registerCodeLensProvider: (_l, p) => { reg.lens = p; return disp; }, createLanguageStatusItem: () => (languageItem = { dispose() {} }) },
  LanguageStatusSeverity: { Information: 0, Warning: 1, Error: 2 },
};
const realLoad = Module._load;
Module._load = function (request, ...rest) { return request === "vscode" ? fake : realLoad.call(this, request, ...rest); };

const makeDoc = (file) => makeDocFrom(file, fs.readFileSync(file, "utf8"));
function makeDocFrom(file, text) {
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
  const dir = path.resolve(__dirname, "fixtures");
  const doc = makeDoc(path.join(dir, "01-order-api.ts"));
  const editor = { document: doc, selection: { active: new Position(25, 14) }, setDecorations: (_t, d) => decorations.push(d) };
  fake.window.activeTextEditor = editor;
  const context = { globalStorageUri: { fsPath: storage }, globalState: { get: (k) => globals.get(k), update: async (k, v) => { globals.set(k, v); } }, extensionPath: path.resolve(__dirname, ".."), extension: { packageJSON: require("../package.json") }, subscriptions: [] };
  const extension = require("../dist/extension.cjs");
  extension.activate(context);
  await sleep(2500);

  // Defaults: hover and panel only. No end-of-line text, no CodeLens.
  const at = new Position(25, 14); // on `order`, where TypeScript puts the squiggle
  const hover = reg.hover.provideHover(doc, at);
  assert(hover, "hover should exist on the error range");
  const text = visible(hover.contents.value);
  for (const p of ["8 mismatches", "id", "status", "customer.email", "Actual", "Expected"]) assert(text.includes(p), `hover has ${p}`);
  assert(/\+5 more/.test(text), "hover counts the rest");
  assert(hover.contents.value.includes("[Open comparison](command:typetangle.showPanel?"), "and leads to the comparison");
  assert(!reg.hover.provideHover(doc, new Position(2, 4)), "no hover away from errors");
  assert.strictEqual(reg.lens.provideCodeLenses(doc).length, 0, "CodeLens is off by default");
  assert.strictEqual(decorations.at(-1).length, 0, "inline text is off by default");

  let html = ""; let post; let renders = 0; const sent = [];
  const view = { webview: { options: {}, onDidReceiveMessage: (f) => { post = f; return disp; }, postMessage: (m) => { sent.push(m); return Promise.resolve(true); }, set html(v) { html = v; renders++; }, get html() { return html; } } };
  reg.view.resolveWebviewView(view);
  assert(/class="card active"/.test(html) && visible(html).includes("customer.address.zip"), "panel renders the active card");
  for (const p of ["id", "status", "customer.email", "customer.address.zip", "customer.address.geo.lng", "items[].price", "items[].tags", "meta[key]"]) assert(html.includes(`title="${p}"`), `panel lists ${p}`);
  // The report buttons run the same commands the hover links used to.
  for (const act of ["copy", "report"]) assert(html.includes(`data-act="${act}"`), `panel offers ${act}`);
  assert(/<button type="button" class="jump"/.test(html) && /<span role="link" tabindex="0" class="goto"/.test(html), "panel navigation can be reached with the keyboard");
  assert(!/<a [^>]*class="(goto|jump)/.test(html), "no href-less links");
  const gen = () => Number(/gen: (\d+)/.exec(html)[1]);
  const oldGen = gen();
  post({ gen: oldGen, line: 25 }); assert.strictEqual(jumps, 1, "a current panel click jumps");

  // Moving the cursor only moves the highlight: the page, and so the scroll position, stays.
  const before = renders;
  handlers.selection({ textEditor: { ...editor, selection: { active: new Position(0, 0) } } });
  assert.strictEqual(renders, before, "no re-render for a cursor move");
  assert.deepStrictEqual(sent.at(-1), { active: -1, stale: false });
  assert(!/Open comparison/.test(statusItem.text), "away from errors the status bar counts them");
  handlers.selection({ textEditor: editor });
  assert.deepStrictEqual(sent.at(-1), { active: 0, stale: false });
  assert(/Open comparison/.test(statusItem.text), "on an error it names the way in");
  const ranBefore = commandsRun.length;
  post({ gen: gen(), act: "copy", file: doc.fileName, start: doc.offsetAt(new Position(25, 13)) }); await sleep(20);
  assert(commandsRun.slice(ranBefore).includes("typetangle.copyReport"), "the panel's Copy report button runs the command");
  // "show all" in a hover opens the panel at that error.
  const link = /command:typetangle\.showPanel\?([^\s")]+)/.exec(hover.contents.value)[1];
  await reg.commands["typetangle.showPanel"](...JSON.parse(decodeURIComponent(link)));
  assert(new RegExp(`const wanted = ${JSON.parse(decodeURIComponent(link))[1]};`).test(html), "the card is revealed");
  assert(commandsRun.includes("typetangle.panel.focus"));

  // The hover's own "Quick Fix" link: offered beside a TypeScript error that TypeTangle explains, and only there.
  assert.deepStrictEqual(reg.actionKinds, ["quickfix"]);
  const tsError = { source: "ts" };
  const offer = (pos, diagnostics) => reg.actions.provideCodeActions(doc, new Range(pos, pos), { diagnostics }) ?? [];
  const [action, ...rest] = offer(at, [tsError]);
  assert(action && rest.length === 0 && /TypeTangle/.test(action.title), "one way in");
  assert.deepStrictEqual(action.diagnostics, [tsError], "attached to TypeScript's own error, which is left as it is");
  assert(!action.isPreferred && !action.edit, "it opens a view and changes nothing");
  assert.strictEqual(offer(at, []).length, 0, "nothing without an error");
  assert.strictEqual(offer(at, [{ source: "eslint" }]).length, 0, "nothing for other tools' problems");
  assert.strictEqual(offer(new Position(2, 4), [tsError]).length, 0, "nothing away from explained errors");
  await reg.commands[action.command.command](...action.command.arguments);
  assert(new RegExp(`const wanted = ${action.command.arguments[1]};`).test(html), "the action reveals its error");
  // From the palette or status bar, the error under the cursor is the one revealed.
  html = ""; fake.window.activeTextEditor = editor; await reg.commands["typetangle.showPanel"]();
  assert(new RegExp(`const wanted = ${action.command.arguments[1]};`).test(html), "no argument: the error under the cursor");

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
  assert.deepStrictEqual(sent.at(-1), { stale: true }, "panel marks its cards out of date instead of blanking");
  assert(/Re-checking/.test(html) && /body\.stale \.card\{[^}]*pointer-events:none/.test(html), "and can dim them and make them inert");
  assert.strictEqual(reg.lens.provideCodeLenses(doc).length, 0);
  assert(/c\.inert = data\.stale/.test(html), "outdated cards leave the tab order too");
  assert.strictEqual(offer(at, [tsError]).length, 0, "no quick fix while re-checking");
  const outdated = action.command.arguments, shown = html;
  await reg.commands["typetangle.showPanel"](...outdated);
  assert.strictEqual(html, shown, "an action offered before the edit reveals nothing");
  clipboard = ""; await reg.commands["typetangle.copyReport"](doc.fileName, doc.offsetAt(new Position(25, 13)));
  assert.strictEqual(clipboard, "", "no stale report can be copied");
  post({ gen: oldGen, line: 25 }); assert.strictEqual(jumps, 1, "a click on an outdated panel does nothing");
  await sleep(2000);
  assert(/7 mismatches/.test(visible(html)) && /7 mismatches[\s\S]*\+4 more/.test(visible(reg.hover.provideHover(doc, at).contents.value)), "re-checked against the edited text");

  post({ gen: oldGen, line: 25 }); assert.strictEqual(jumps, 1, "still ignored after the re-check");

  // Close without saving: the unsaved text is forgotten and the disk is the truth again.
  doc.getText = () => original; doc.version = 3; doc.isDirty = false;
  handlers.close(doc);
  assert(!reg.hover.provideHover(doc, at), "closed document has no results");
  await sleep(2000);
  assert(/8 mismatches/.test(visible(html)) && /\+5 more/.test(visible(reg.hover.provideHover(doc, at).contents.value)), "back to what is on disk");

  // An error TypeScript has said all about: no hover, but the panel, the status bar and the Quick Fix keep it.
  const plain = makeDoc(path.join(dir, "11-repeats-and-returns.ts"));
  const onReturn = new Position(6, 4);
  const plainEditor = { document: plain, selection: { active: onReturn }, setDecorations() {} };
  fake.window.activeTextEditor = plainEditor;
  handlers.change({ document: plain, contentChanges: [{}] });
  await sleep(2000);
  assert.strictEqual(reg.hover.provideHover(plain, onReturn), undefined, "nothing to add, so no hover");
  assert(/sceneBounds return value · 4 mismatches/.test(visible(html)) && /class="card active"/.test(html), "the panel has the whole comparison");
  assert(statusItem.shown && /Open comparison/.test(statusItem.text), "the status bar leads there");
  const [quiet] = reg.actions.provideCodeActions(plain, new Range(onReturn, onReturn), { diagnostics: [tsError] }) ?? [];
  assert(quiet, "and so does the Quick Fix");
  await reg.commands[quiet.command.command](...quiet.command.arguments);
  assert(new RegExp(`const wanted = ${quiet.command.arguments[1]};`).test(html), "which reveals the card");
  fake.window.activeTextEditor = editor;

  // One that says all about itself, but not about the rest of its comparison: a line that counts the others.
  const card = makeDoc(path.join(dir, "04-action-union.ts"));
  const lineText = fs.readFileSync(card.fileName, "utf8").split("\n")[18];
  const onId = new Position(18, lineText.indexOf("id:"));
  fake.window.activeTextEditor = { document: card, selection: { active: onId }, setDecorations() {} };
  handlers.change({ document: card, contentChanges: [{}] });
  await sleep(2000);
  assert(/^2 other issues in `action` · Open comparison/.test(visible(reg.hover.provideHover(card, onId).contents.value)), "the others are counted");
  fake.window.activeTextEditor = editor;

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
  const explains = () => (reg.actions.provideCodeActions(main, new Range(onO, onO), { diagnostics: [tsError] }) ?? []).length === 1;
  assert(explains(), "unsaved dependency text is used while it is open");
  handlers.close(dep);
  await sleep(2000);
  assert(!explains(), "discarded dependency text no longer causes errors");
  fs.rmSync(tmp, { recursive: true, force: true });
  fake.window.activeTextEditor = editor;

  // Opt-in surfaces.
  settings.codeLens = true; settings.inline = true;
  handlers.change({ document: doc, contentChanges: [{}] });
  await sleep(2000);
  const lenses = reg.lens.provideCodeLenses(doc);
  assert.strictEqual(lenses.length, 1); assert(/8 mismatches/.test(lenses[0].command.title));
  const [lensFile, lensStart] = lenses[0].command.arguments;
  assert(lensFile === doc.fileName && lensStart === doc.offsetAt(new Position(25, 13)), "a lens opens its own error, wherever the cursor is");
  const last = decorations.at(-1);
  assert(last.length === 1 && /8 mismatches/.test(last[0].renderOptions.after.contentText), "inline text when enabled");

  // First use: introduced once, at an error of the person's own that has several mismatches.
  assert.strictEqual(prompts.length, 0, "someone who has opened a comparison needs no introduction");
  const own = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "tt-first-"));
  const put = (name, source) => { const file = path.join(own, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, source); return makeDoc(file); };
  const wrong = "type T = { a: number; b: number };\ndeclare const v: { a: string; b: string };\nexport const t: T = v;\n";
  const underline = { source: "ts", range: new Range(new Position(2, 13), new Position(2, 14)) };
  const show = async (d, shown) => { diagnostics = shown; handlers.active((fake.window.activeTextEditor = { document: d, selection: { active: new Position(0, 0) }, setDecorations() {} })); await sleep(700); };
  const arrive = async (d) => { handlers.diagnostics({ uris: [d.uri] }); await sleep(50); };
  const focus = async (focused) => { fake.window.state = { focused }; handlers.focus(fake.window.state); await sleep(50); };
  const mine = put("mine.ts", wrong), other = put("other.ts", wrong);
  fake.workspace.textDocuments = [mine, other];

  await show(mine, [underline]);
  assert.strictEqual(prompts.length, 0, "nor does someone who updates: the flag from the old welcome still counts");
  globals.clear();
  const one = [{ source: "ts", range: new Range(new Position(0, 13), new Position(0, 14)) }];
  await show(put("clean.ts", "export const a = 1;\n"), []);
  await show(put("simple.ts", "export const a: { x: number } = { x: 'no' };\n"), [{ source: "ts", range: new Range(new Position(0, 34), new Position(0, 35)) }]);
  await show(put("guess.ts", "declare const v: { a: string; b: string };\nexport const t: { a: number; b: number } | { a: boolean; b: boolean; c: 1 } = v;\n"), [{ source: "ts", range: new Range(new Position(1, 13), new Position(1, 14)) }]);
  await show(put("node_modules/dep/index.ts", wrong), [underline]);
  mine.isDirty = true; await show(mine, [underline]); mine.isDirty = false;
  await show(mine, []); // the editor's TypeScript has not reported yet
  await show(mine, [{ ...underline, source: "eslint" }]);
  await show(mine, one); // it reports something else
  assert.deepStrictEqual(prompts, [], "no introduction without a solid, current error of one's own");
  assert(!globals.size, "and the one chance is not used up");
  // The editor's errors arrive after ours, with the cursor untouched. First for another file, then while the window is in the background.
  diagnostics = [underline]; await arrive(other);
  await focus(false); await arrive(mine); await show(mine, [underline]);
  assert.deepStrictEqual(prompts, [], "nothing for another file, or in a window nobody is looking at");
  assert(!globals.size, "which does not use up the chance either");
  await focus(true);
  assert.deepStrictEqual(prompts, ["TypeTangle found 2 mismatches at line 3."], "introduced when the person is back");
  await arrive(mine); await focus(false); await focus(true); await show(other, [underline]);
  assert.strictEqual(prompts.length, 1, "once");
  globals.clear(); prompts.length = 0; await show(mine, []); diagnostics = [underline]; await arrive(mine);
  assert.strictEqual(prompts.length, 1, "in a focused window, as soon as the editor shows the error");
  extension.activate(context); await sleep(1000);
  assert.strictEqual(prompts.length, 1, "dismissed: never again, in this window or the next");
  reg.view.resolveWebviewView(view); // the second activation registered its own panel

  // "Open comparison" opens the error it named, whatever has happened since.
  const later = async (change, at = underline) => {
    globals.clear(); let click; answer = new Promise((r) => { click = r; }); commandsRun.length = 0; messages.length = 0;
    await show(mine, [at]); await show(other, []);
    change?.(); click("Open comparison"); await sleep(1200);
    return fake.window.activeTextEditor.document.fileName;
  };
  assert.strictEqual(await later(), mine.fileName, "from another file, back to the error's own");
  assert(new RegExp(`const wanted = ${wrong.lastIndexOf("t: T")};`).test(html) && commandsRun.includes("typetangle.panel.focus"), "with its card revealed");
  const edit = (text) => () => { Object.assign(mine, { ...makeDocFrom(mine.fileName, text), version: mine.version + 1, isDirty: true }); handlers.change({ document: mine, contentChanges: [{}] }); };
  assert.strictEqual(await later(edit(`// moved down\n${wrong}`)), mine.fileName, "the error moved");
  assert(new RegExp(`const wanted = ${`// moved down\n${wrong}`.lastIndexOf("t: T")};`).test(html), "and is found where it is now");
  const restore = (text = wrong) => { fs.writeFileSync(mine.fileName, text); edit(text)(); mine.isDirty = false; };
  const refused = async (why, change, at) => {
    assert.strictEqual(await later(change, at), other.fileName, `${why}: the person stays where they are`);
    assert(messages.some((m) => /has changed or is no longer available/.test(m)) && !commandsRun.includes("typetangle.panel.focus"), `${why}: and is told, not shown something else`);
    restore();
  };
  restore();
  await refused("resolved", edit(wrong.replace(/string/g, "number")));
  await refused("a different error at the same offset", edit(wrong.replace(/string/g, "boolean").replace("type T = { a: number", "type T = { a: string")));
  const twins = `${wrong}export const u: T = v;\n`;
  restore(twins);
  assert.strictEqual(await later(), mine.fileName, "of two with the same message");
  assert(new RegExp(`const wanted = ${twins.indexOf("t: T")};`).test(html), "the one that was named");
  restore(twins);
  await refused("fixed, while another with the same message stays", edit(twins.replace("export const t: T = v;", "")));
  const block = "{\n  const t: T = v;\n}\n", single = wrong.replace("export const t: T = v;\n", block), inBlock = { source: "ts", range: new Range(new Position(3, 8), new Position(3, 9)) };
  restore(single + block);
  await refused("two that look alike, one of them removed", edit(`// one left\n${single}`), inBlock);
  restore(single);
  await refused("copied, so that there are two now", edit(`// two now\n${single}${block}`), inBlock);
  await refused("deleted", () => { fake.workspace.textDocuments = [other]; fake.workspace.gone = mine.fileName; });
  fake.workspace.textDocuments = [mine, other]; fake.workspace.gone = undefined;

  // "Try an example" from the notification; the example itself is never introduced.
  globals.clear(); answer = "Try an example"; prompts.length = 0;
  await show(mine, [underline]); await sleep(1200);
  assert.strictEqual(path.dirname(fake.window.activeTextEditor.document.fileName), storage, "the example opens");
  assert.strictEqual(prompts.length, 1);
  answer = undefined; diagnostics = []; fake.workspace.textDocuments = [];
  fs.rmSync(own, { recursive: true, force: true });

  // Status tells apart filtered, unexplained and clean.
  settings.codeLens = false; settings.inline = false;
  const st = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "tt-status-"));
  for (const [name, source, expected] of [
    ["clean.ts", "export const a: number = 1;\n", /No type errors/],
    ["simple.ts", "export const a: { x: number } = { x: 'no' };\n", /TypeScript's message is enough/],
    ["other.ts", "export const a = missingName;\n", /1 error here TypeTangle doesn't explain/],
  ]) {
    const file = path.join(st, name); fs.writeFileSync(file, source);
    const d = makeDoc(file);
    fake.window.activeTextEditor = { document: d, selection: { active: new Position(0, 0) }, setDecorations() {} };
    handlers.change({ document: d, contentChanges: [{}] });
    await sleep(1500);
    assert.strictEqual(statusItem.shown, false, `${name}: nothing to open, so nothing in the status bar`);
    assert.strictEqual(languageItem.text, "TypeTangle is on", `${name}: still visibly on`);
    assert.match(languageItem.detail, expected, name);
    assert.strictEqual(languageItem.command.command, "typetangle.tryExample", name);
  }
  assert(/type errors TypeTangle/.test(visible(html)) && html.includes('class="example"'), "panel explains the empty state and offers the example");

  // Try an example: scratch file in extension storage, five differences, edits are never overwritten.
  commandsRun.length = 0;
  await reg.commands["typetangle.tryExample"]();
  await sleep(2500);
  const example = fake.window.activeTextEditor.document;
  assert.strictEqual(path.dirname(example.fileName), storage, "written to extension storage, not a workspace");
  assert(commandsRun.includes("editor.action.showHover"), "hover is opened for the person");
  assert(/more/.test(visible(reg.hover.provideHover(example, example.positionAt(example.getText().indexOf("data);"))).contents.value)), "and has something to say");
  fs.writeFileSync(example.fileName, "// my edits\n");
  fake.workspace.textDocuments = [{ uri: { fsPath: example.fileName }, isDirty: true }];
  await reg.commands["typetangle.tryExample"]();
  assert.strictEqual(fs.readFileSync(example.fileName, "utf8"), "// my edits\n", "unsaved edits are left alone");
  fs.rmSync(st, { recursive: true, force: true }); fs.rmSync(storage, { recursive: true, force: true });

  console.log("extension smoke test: OK  (hover, panel, report privacy, stale results, close, opt-in surfaces, first use, status, example)");
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
