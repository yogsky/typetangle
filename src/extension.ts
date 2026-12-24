import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import ts from "typescript";
import * as vscode from "vscode";
import { Session } from "./session.ts";
import { formatReport, type Explained } from "./explain.ts";
import { EXAMPLE_FILE, EXAMPLE_SOURCE } from "./example.ts";
import { emptyNote, fileState, languageStatus, statusText, type FileState } from "./status.ts";
import { combined, headline, hoverMarkdown, inlineText, panelHtml, worthShowing, type PanelItem } from "./render.ts";

const LANGS = ["typescript", "typescriptreact"];
const WELCOMED = "typetangle.welcomed";

/** TypeScript version the project itself uses (nearest node_modules/typescript), cached per directory. */
const projectTsCache = new Map<string, string | undefined>();
function projectTsVersion(file: string): string | undefined {
  let dir = path.dirname(file);
  const visited: string[] = [];
  for (;;) {
    if (projectTsCache.has(dir)) {
      const hit = projectTsCache.get(dir);
      for (const v of visited) projectTsCache.set(v, hit);
      return hit;
    }
    visited.push(dir);
    try {
      const v = (JSON.parse(fs.readFileSync(path.join(dir, "node_modules", "typescript", "package.json"), "utf8")) as { version?: string }).version;
      if (v) {
        for (const x of visited) projectTsCache.set(x, v);
        return v;
      }
    } catch {
      /* keep climbing */
    }
    const up = path.dirname(dir);
    if (up === dir) {
      for (const x of visited) projectTsCache.set(x, undefined);
      return undefined;
    }
    dir = up;
  }
}
/** Whether a position is on one of the errors an explanation covers. */
const covers = (e: Explained, offset: number) => e.ranges.some((r) => offset >= r.start && offset <= r.start + r.length);
/** Whether any part of a range is on one of them. */
const touches = (doc: vscode.TextDocument, e: Explained, { start, end }: vscode.Range) => e.ranges.some((r) => doc.offsetAt(start) <= r.start + r.length && doc.offsetAt(end) >= r.start);
const tsErrors = (list: readonly vscode.Diagnostic[]) => list.filter((d) => d.source === "ts");
/** Several mismatches, from a finished comparison with the very type TypeScript means: not a guessed variant or one overload of many. */
const isSolid = (e: Explained) => !e.object && !e.overloaded && !e.result.incomplete && combined(e.result.issues).length > 1 && !e.result.issues.some((i) => i.closest);

const minor = (v: string) => v.split(".").slice(0, 2).join(".");

export function activate(context: vscode.ExtensionContext) {
  const session = new Session(path.join(context.extensionPath, "dist", "lib"));
  // Results remember the document version and the workspace edit count they were computed from; anything older is never shown or acted on.
  const results = new Map<string, { version: number; epoch: number; list: Explained[]; state: FileState }>();
  let epoch = 0;
  let hoverEpoch = 0;
  let pending = false;
  const stored = (doc: vscode.TextDocument) => {
    const r = results.get(doc.uri.toString());
    return r && r.version === doc.version && r.epoch === epoch ? r.list : undefined;
  };
  const current = (doc: vscode.TextDocument) => stored(doc) ?? [];
  const stateOf = (doc: vscode.TextDocument): FileState => results.get(doc.uri.toString())?.state ?? { kind: "clean" };
  const output = vscode.window.createOutputChannel("TypeTangle");
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 0);
  status.command = "typetangle.showPanel";
  const language = vscode.languages.createLanguageStatusItem("typetangle.state", LANGS);
  language.name = "TypeTangle";
  language.text = "TypeTangle is on";
  const inlineDeco = vscode.window.createTextEditorDecorationType({ after: { margin: "0 0 0 2em" } });
  const lensEmitter = new vscode.EventEmitter<void>();
  const panel = new PanelProvider(stored, stateOf, (doc, pos) => reveal(doc, pos), (file, start) => void goto(file, start), () => void tryExample());
  let timer: ReturnType<typeof setTimeout> | undefined;

  const config = () => vscode.workspace.getConfiguration("typetangle");
  const isTs = (d: vscode.TextDocument) => LANGS.includes(d.languageId) && d.uri.scheme === "file";

  /** Unsaved text overrides the disk; a clean or closed document must not. */
  const syncText = (doc: vscode.TextDocument) => session.setText(doc.fileName, doc.isDirty ? doc.getText() : undefined);

  function compute(doc: vscode.TextDocument) {
    const t0 = Date.now();
    let list: Explained[] = [];
    let state: FileState = { kind: "failed" };
    try {
      syncText(doc);
      const min = config().get<number>("minDifferences", 2);
      const { explained, errors } = session.analyze(doc.fileName);
      list = explained.filter((e) => worthShowing(e, min));
      state = fileState(list.length, explained.length, errors);
    } catch (err) {
      output.appendLine(`TypeTangle failed on ${doc.fileName}: ${(err as Error).stack ?? err}`);
    }
    results.set(doc.uri.toString(), { version: doc.version, epoch, list, state });
    output.appendLine(`${doc.fileName}: ${list.length} explained in ${Date.now() - t0}ms`);
  }

  function paint(editor: vscode.TextEditor | undefined) {
    if (!editor || !isTs(editor.document)) {
      status.hide();
      panel.update(undefined);
      return;
    }
    const list = current(editor.document);
    const decorations: vscode.DecorationOptions[] = config().get<boolean>("inline", false)
      ? list.flatMap((e) => (e.sites ?? [e]).map(({ start }) => {
          const line = editor.document.lineAt(editor.document.positionAt(start).line);
          return {
            range: new vscode.Range(line.range.end, line.range.end),
            renderOptions: { after: { contentText: `  ◂ ${inlineText(e)}`, color: new vscode.ThemeColor("editorCodeLens.foreground"), fontStyle: "italic" } },
          };
        }))
      : [];
    editor.setDecorations(inlineDeco, decorations);
    showStatus(editor);
    lensEmitter.fire();
    panel.update(editor);
  }

  function showStatus(editor: vscode.TextEditor) {
    // While a re-check is pending there is nothing truthful to say yet: keep what was there.
    if (!stored(editor.document)) return;
    const offset = editor.document.offsetAt(editor.selection.active);
    const onError = current(editor.document).some((e) => covers(e, offset));
    const state = stateOf(editor.document);
    const label = statusText(state, onError);
    if (label) {
      status.text = label.text;
      status.tooltip = label.tooltip;
      status.show();
    } else status.hide();
    const quiet = languageStatus(state);
    language.text = quiet.text;
    language.detail = quiet.detail;
    language.severity = state.kind === "failed" ? vscode.LanguageStatusSeverity.Warning : vscode.LanguageStatusSeverity.Information;
    language.command = quiet.action === "open" ? { command: "typetangle.showPanel", title: "Open comparison" } : { command: "typetangle.tryExample", title: "Try an example" };
  }

  function refresh(editor: vscode.TextEditor | undefined, delay = 0) {
    if (timer) clearTimeout(timer);
    pending = true;
    timer = setTimeout(() => {
      pending = false;
      if (editor && isTs(editor.document)) compute(editor.document);
      paint(editor);
      void welcome();
    }, delay);
  }

  /** The explanation a hover link or the cursor points at, only if it still matches the code. */
  function findHit(file: string | undefined, start: number): Explained | undefined {
    const editor = vscode.window.activeTextEditor;
    if (file) return [...results.values()].filter((r) => r.epoch === epoch).flatMap((r) => r.list).find((e) => e.fileName === file && e.start === start);
    if (!editor) return undefined;
    const offset = editor.document.offsetAt(editor.selection.active);
    return current(editor.document).find((e) => covers(e, offset));
  }
  const noHit = () => void vscode.window.showInformationMessage(pending ? "TypeTangle: still re-checking, try again in a moment" : "TypeTangle: put the cursor on an explained error first");

  /** Any edit, revert or close can move or remove what we showed: drop it at once, then re-check the active file. */
  function invalidate() {
    epoch++;
    const editor = vscode.window.activeTextEditor;
    refresh(editor, 500);
    if (editor && isTs(editor.document)) {
      editor.setDecorations(inlineDeco, []);
      lensEmitter.fire();
      panel.update(editor);
    }
  }

  async function goto(file: string, start: number) {
    const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
    const pos = doc.positionAt(start);
    await vscode.window.showTextDocument(doc, { selection: new vscode.Range(pos, pos), preview: true });
  }

  function reveal(doc: vscode.TextDocument, pos: vscode.Position) {
    void vscode.window.showTextDocument(doc, { selection: new vscode.Range(pos, pos), preserveFocus: false });
  }

  /** Opens a scratch file with a known five-difference error. It lives in the extension's own storage, never the workspace. */
  async function tryExample() {
    void context.globalState.update(WELCOMED, true);
    const file = path.join(context.globalStorageUri.fsPath, EXAMPLE_FILE);
    const open = vscode.workspace.textDocuments.find((d) => d.uri.fsPath === file);
    // Never overwrite edits the person is in the middle of.
    if (!open?.isDirty) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, EXAMPLE_SOURCE);
    }
    const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
    const at = doc.positionAt(Math.max(0, doc.getText().indexOf("data);")));
    await vscode.window.showTextDocument(doc, { selection: new vscode.Range(at, at), preview: false });
    refresh(vscode.window.activeTextEditor, 0);
    setTimeout(() => {
      if (vscode.window.activeTextEditor?.document.uri.fsPath === file) void vscode.commands.executeCommand("editor.action.showHover");
    }, 800);
  }

  /** Once per install, at the first error in the person's own code where the comparison clearly adds something. */
  async function welcome() {
    const doc = vscode.window.activeTextEditor?.document;
    // Unsaved code is code still being written: half an object is not a mismatch worth pointing out.
    if (!doc || doc.isDirty || !vscode.window.state.focused || context.globalState.get<boolean>(WELCOMED) || /[\\/]node_modules[\\/]/.test(doc.fileName)) return;
    const list = current(doc);
    if (!list.some(isSolid)) return;
    // Only what the editor underlines too: its TypeScript can still be loading, or be another version.
    const shown = tsErrors(vscode.languages.getDiagnostics(doc.uri));
    const e = list.filter(isSolid).find((x) => shown.some((d) => touches(doc, x, d.range)));
    if (!e) return;
    void context.globalState.update(WELCOMED, true);
    const text = doc.getText();
    const pick = await vscode.window.showInformationMessage(`TypeTangle found ${headline(e)} at line ${e.line}.`, "Open comparison", "Try an example");
    if (pick === "Try an example") await tryExample();
    else if (pick) await openLater(e, text, list);
  }

  /** Opens the comparison of an error found a while ago, in `text` and among `list`, or says so when it cannot be told which one that is now. */
  async function openLater(e: Explained, text: string, list: Explained[]) {
    const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(e.fileName)).then((d) => d, () => undefined); // the file may be gone
    if (doc && !stored(doc)) compute(doc);
    const lineOf = (x: { line: number }, source: string) => source.split("\n")[x.line - 1]?.trim();
    // Every place with the same message on the same line of code; one comparison can stand for several.
    const alike = (all: Explained[], source: string) => all.filter((x) => x.native === e.native).flatMap((x) => x.sites ?? [x]).filter((x) => lineOf(x, source) === lineOf(e, text));
    const now = doc ? alike(current(doc), doc.getText()) : [];
    // In the same text it is where it was. In a changed one, only if nothing looked like it then and nothing else does now.
    const hit = doc?.getText() === text ? now.find((x) => x.start === e.start) : now.length === 1 && alike(list, text).length === 1 ? now[0] : undefined;
    if (!hit) return void vscode.window.showInformationMessage("TypeTangle: that comparison has changed or is no longer available.");
    await goto(e.fileName, hit.start);
    await vscode.commands.executeCommand("typetangle.showPanel", e.fileName, hit.start, epoch);
  }

  const configs = vscode.workspace.createFileSystemWatcher("**/tsconfig*.json");
  context.subscriptions.push(
    output,
    status,
    language,
    inlineDeco,
    vscode.window.registerWebviewViewProvider("typetangle.panel", panel),
    vscode.window.onDidChangeActiveTextEditor((e) => refresh(e, 0)),
    vscode.window.onDidChangeTextEditorSelection((e) => {
      if (!isTs(e.textEditor.document)) return;
      showStatus(e.textEditor);
      panel.update(e.textEditor);
    }),
    // The editor's own errors often arrive after ours, or while the person is in another window.
    vscode.languages.onDidChangeDiagnostics(({ uris }) => {
      const active = vscode.window.activeTextEditor?.document.uri.toString();
      if (uris.some((u) => u.toString() === active)) void welcome();
    }),
    vscode.window.onDidChangeWindowState(() => void welcome()),
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (!isTs(e.document) || e.contentChanges.length === 0) return;
      syncText(e.document);
      invalidate();
    }),
    vscode.workspace.onDidCloseTextDocument((doc) => {
      if (!isTs(doc)) return;
      session.setText(doc.fileName, undefined);
      results.delete(doc.uri.toString());
      invalidate();
    }),
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (isTs(doc)) syncText(doc);
      refresh(vscode.window.activeTextEditor, 0);
    }),
    vscode.workspace.onDidChangeConfiguration((e) => e.affectsConfiguration("typetangle") && (e.affectsConfiguration("typetangle.minDifferences") ? refresh(vscode.window.activeTextEditor, 0) : paint(vscode.window.activeTextEditor))),
    configs,
    ...[configs.onDidChange, configs.onDidCreate, configs.onDidDelete].map((on) =>
      on(() => {
        session.reset();
        refresh(vscode.window.activeTextEditor, 0);
      }),
    ),
    vscode.commands.registerCommand("typetangle.goto", (file: string, start: number) => {
      // Offsets in a hover link are only good for the code that hover was built from.
      if (hoverEpoch === epoch) return goto(file, start);
      void vscode.window.setStatusBarMessage("TypeTangle: the code changed, hover again", 3000);
      return undefined;
    }),
    vscode.commands.registerCommand("typetangle.copyReport", async (file: string, start: number) => {
      const hit = findHit(file, start);
      if (!hit) return noHit();
      await vscode.env.clipboard.writeText(formatReport(hit));
      void vscode.window.setStatusBarMessage("TypeTangle: report copied", 3000);
    }),
    vscode.commands.registerCommand("typetangle.reportIssue", async (file: string, start: number) => {
      const hit = findHit(file, start);
      if (!hit) return noHit();
      const fence = "```";
      const body = [
        "**What looks wrong?** (replace this line)",
        "",
        "<details><summary>TypeTangle report</summary>",
        "",
        `${fence}\n${formatReport(hit)}\n${fence}`,
        "",
        `TypeScript says (${hit.code}):`,
        `${fence}\n${hit.native.split("\n").slice(0, 8).join("\n")}\n${fence}`,
        "",
        `TypeTangle ${context.extension.packageJSON.version}, analysed with TypeScript ${ts.version}`,
        "</details>",
      ].join("\n");
      await vscode.env.clipboard.writeText(body);
      void vscode.window.showInformationMessage("TypeTangle: report copied to your clipboard. Check it for private type names or values, then paste it into the issue.");
      const bugs = (context.extension.packageJSON as { bugs?: { url?: string } }).bugs?.url;
      if (!bugs) return;
      // Nothing from the user's code goes in the URL: GitHub receives a URL as soon as the page opens.
      const placeholder = "Paste the copied TypeTangle report here (Cmd+V / Ctrl+V). Review it first: it can include type names and values from your code.";
      const url = `${bugs.replace(/\/$/, "")}/new?title=${encodeURIComponent("Bad explanation")}&body=${encodeURIComponent(placeholder)}`;
      await vscode.env.openExternal(vscode.Uri.parse(url));
    }),
    vscode.commands.registerCommand("typetangle.tryExample", tryExample),
    vscode.commands.registerCommand("typetangle.showPanel", async (file?: string, start?: number, at?: number) => {
      void context.globalState.update(WELCOMED, true);
      // Without a named error (palette, status bar) go to the one under the cursor.
      const under = typeof file === "string" ? undefined : findHit(undefined, 0);
      await vscode.commands.executeCommand("typetangle.panel.focus");
      if (under) panel.reveal(under.start);
      // A link names its error; only honour it while what offered the link still matches the code.
      else if (typeof file === "string" && typeof start === "number" && (at ?? hoverEpoch) === epoch) panel.reveal(start);
    }),
    // A way in that does not depend on the hover: the lightbulb, Ctrl/Cmd+. and the "Quick Fix" link under an error
    // (which a very tall TypeScript message pushes to the end of the hover). It opens the comparison and changes nothing.
    vscode.languages.registerCodeActionsProvider(
      LANGS,
      {
        provideCodeActions(doc, range, context) {
          if (context.only && !context.only.intersects(vscode.CodeActionKind.QuickFix)) return undefined;
          const errors = tsErrors(context.diagnostics);
          if (!errors.length) return undefined;
          if (!stored(doc)) {
            if (pending || !results.has(doc.uri.toString())) return undefined;
            compute(doc);
          }
          const hit = current(doc).find((e) => touches(doc, e, range));
          if (!hit) return undefined;
          const action = new vscode.CodeAction("Open comparison (TypeTangle)", vscode.CodeActionKind.QuickFix);
          action.diagnostics = errors;
          action.command = { command: "typetangle.showPanel", title: action.title, arguments: [hit.fileName, hit.start, epoch] };
          return [action];
        },
      },
      { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] },
    ),
    vscode.commands.registerCommand("typetangle.refresh", () => {
      session.reset();
      refresh(vscode.window.activeTextEditor, 0);
    }),
    vscode.languages.registerHoverProvider(LANGS, {
      provideHover(doc, pos) {
        const offset = doc.offsetAt(pos);
        // While a re-check is scheduled show nothing; a file that only went stale because another one changed is re-checked here.
        if (!stored(doc)) {
          if (pending || !results.has(doc.uri.toString())) return undefined;
          compute(doc);
        }
        hoverEpoch = epoch;
        const hit = current(doc).find((e) => covers(e, offset));
        if (!hit) return undefined;
        const projectTs = projectTsVersion(doc.uri.fsPath);
        const versionNote =
          projectTs && minor(projectTs) !== minor(ts.version)
            ? `\n\n_Checked with TypeScript ${ts.version}; this project uses ${projectTs}, so results can rarely differ._`
            : "";
        // Nothing to add to TypeScript's message: no hover. The panel, the status bar and the Quick Fix still have the error.
        const added = hoverMarkdown(hit, offset);
        if (!added) return undefined;
        const md = new vscode.MarkdownString(added + versionNote);
        md.supportHtml = true;
        md.supportThemeIcons = true;
        md.isTrusted = { enabledCommands: ["typetangle.showPanel", "typetangle.goto"] };
        return new vscode.Hover(md);
      },
    }),
    vscode.languages.registerCodeLensProvider(LANGS, {
      onDidChangeCodeLenses: lensEmitter.event,
      provideCodeLenses(doc) {
        if (!config().get<boolean>("codeLens", false)) return [];
        return current(doc).flatMap((e) => (e.sites ?? [e]).map(({ start }) => {
          const pos = doc.positionAt(start);
          return new vscode.CodeLens(new vscode.Range(pos.line, 0, pos.line, 0), {
            title: `$(search) TypeTangle: ${headline(e)}`,
            command: "typetangle.showPanel",
            arguments: [e.fileName, e.start, epoch], // this error, wherever the cursor is
          });
        }));
      },
    }),
  );

  refresh(vscode.window.activeTextEditor, 0);
}

export function deactivate() {}

class PanelProvider implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;
  private editor: vscode.TextEditor | undefined;
  /** The current rendering without its cursor highlight, so moving the cursor never rebuilds the page. */
  private rendered = "";
  private renderedFor = "";
  private generation = 0;
  /** Offset of the error a "show all" link asked for. */
  private wanted: number | undefined;

  constructor(
    private stored: (doc: vscode.TextDocument) => Explained[] | undefined,
    private stateOf: (doc: vscode.TextDocument) => FileState,
    private jump: (doc: vscode.TextDocument, pos: vscode.Position) => void,
    private goto: (file: string, start: number) => void,
    private example: () => void,
  ) {}

  resolveWebviewView(view: vscode.WebviewView) {
    this.view = view;
    this.rendered = "";
    view.webview.options = { enableScripts: true, localResourceRoots: [] };
    view.webview.onDidReceiveMessage((msg: { gen?: number; line?: number; goto?: { file: string; start: number }; example?: boolean; act?: "copy" | "report"; file?: string; start?: number }) => {
      if (msg.example) return this.example();
      // Ignore clicks on a rendering that no longer matches the code.
      if (msg.gen !== this.generation || !this.editor || !this.stored(this.editor.document)) return;
      if (msg.act) void vscode.commands.executeCommand(msg.act === "copy" ? "typetangle.copyReport" : "typetangle.reportIssue", msg.file, msg.start);
      else if (msg.goto) this.goto(msg.goto.file, msg.goto.start);
      else if (this.editor && msg.line !== undefined) this.jump(this.editor.document, new vscode.Position(msg.line, 0));
    });
    // A hidden view is rebuilt from the last HTML, which can carry an old highlight.
    view.onDidChangeVisibility?.(() => {
      if (!view.visible) return;
      this.rendered = "";
      this.update(this.editor);
    });
    this.update(this.editor ?? vscode.window.activeTextEditor);
  }

  /** Scroll to one error's card and open its lists. */
  reveal(start: number) {
    this.wanted = start;
    this.rendered = "";
    this.update(vscode.window.activeTextEditor ?? this.editor);
  }

  update(editor: vscode.TextEditor | undefined) {
    this.editor = editor;
    if (!this.view) return;
    const doc = editor?.document;
    const found = doc ? this.stored(doc) : [];
    const key = doc?.uri.toString() ?? "";
    // While this file is being re-checked, keep its cards in place, dimmed and inert, instead of blanking the panel.
    if (!found && this.rendered && this.renderedFor === key) {
      void this.view.webview.postMessage({ stale: true });
      return;
    }
    const list = found ?? [];
    const cursor = editor ? editor.document.offsetAt(editor.selection.active) : -1;
    const items: PanelItem[] = list.map((e, index) => ({
      explained: e,
      codeLine: doc!.lineAt(doc!.positionAt(e.start).line).text,
      active: covers(e, cursor),
      index,
      lineAt: (loc) => doc!.positionAt(loc.start).line + 1,
    }));
    const body = found
      ? panelHtml(items, doc ? vscode.workspace.asRelativePath(doc.uri) : "a TypeScript file, or try the example", doc ? emptyNote(this.stateOf(doc)) : "Open")
      : `<p style="color:var(--vscode-descriptionForeground)">Checking…</p>`;
    const lines = JSON.stringify(list.map((e) => doc!.positionAt(e.start).line));
    const content = body.replaceAll('class="card active"', 'class="card"') + lines;
    const active = Number(/class="card active" data-index="(\d+)"/.exec(body)?.[1] ?? -1);
    // Re-rendering drops keyboard focus, so only do it when something actually changed.
    if (content === this.rendered) {
      void this.view.webview.postMessage({ active, stale: false });
      return;
    }
    const wanted = found ? this.wanted : undefined;
    if (found) this.wanted = undefined;
    this.rendered = found ? content : "";
    this.renderedFor = key;
    const gen = ++this.generation;
    const nonce = randomUUID();
    this.view.webview.html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'"></head><body>${body}<script nonce="${nonce}">
${panelScript(gen, lines, JSON.stringify(key).replace(/</g, "\\u003c"), wanted)}
</script></body></html>`;
  }
}

/** Runs in the webview. Keeps what the person opened and where they scrolled across re-renders. */
const panelScript = (gen: number, lines: string, file: string, wanted: number | undefined) => `
const vscode = acquireVsCodeApi(); const lines = ${lines}; const file = ${file};
const state = vscode.getState() || {}; state.open = state.open || {}; state.scroll = state.scroll || {};
const save = () => vscode.setState(state);
document.querySelectorAll('.goto').forEach(a => {
  // A name in a group's heading leads to the code; only the rest of the heading folds the group.
  const go = (event) => { event.preventDefault(); event.stopPropagation(); vscode.postMessage({ gen: ${gen}, goto: { file: a.dataset.file, start: +a.dataset.start } }); };
  a.addEventListener('click', go);
  a.addEventListener('keydown', (event) => { if (event.key === 'Enter') go(event); });
});
document.querySelectorAll('.jump').forEach(a => a.addEventListener('click', () => vscode.postMessage({ gen: ${gen}, line: lines[+a.dataset.index] })));
document.querySelectorAll('.act').forEach(a => a.addEventListener('click', () => vscode.postMessage({ gen: ${gen}, act: a.dataset.act, file: a.dataset.file, start: +a.dataset.start })));
document.querySelectorAll('.example').forEach(a => a.addEventListener('click', () => vscode.postMessage({ example: true })));
document.querySelectorAll('details[data-k]').forEach(d => { const k = d.dataset.k; if (k in state.open) d.open = state.open[k]; d.addEventListener('toggle', () => { state.open[k] = d.open; save(); }); });
function unfold(fold, open) {
  fold.classList.toggle('open', open);
  fold.querySelector('.all').hidden = !open;
  fold.querySelector('.toggle').setAttribute('aria-expanded', String(open));
}
document.querySelectorAll('.fold').forEach(f => {
  const k = f.dataset.k;
  if (state.open[k]) unfold(f, true);
  f.querySelector('.toggle').addEventListener('click', () => { state.open[k] = !f.classList.contains('open'); unfold(f, state.open[k]); save(); });
});
function highlight(index, follow) {
  document.querySelectorAll('.card').forEach(c => c.classList.toggle('active', +c.dataset.index === index));
  const card = document.querySelector('.card.active');
  if (card && follow && state.active !== file + ':' + index) card.scrollIntoView({ block: 'nearest' });
  state.active = file + ':' + index; save();
}
window.scrollTo(0, state.scroll[file] || 0);
const current = document.querySelector('.card.active');
highlight(current ? +current.dataset.index : -1, true);
const wanted = ${wanted ?? "null"};
if (wanted !== null) {
  const card = [...document.querySelectorAll('.card')].find(c => c.dataset.starts.split(' ').includes(String(wanted)));
  if (card) {
    card.querySelectorAll('details.group').forEach(d => d.open = true); // rows are the comparison; long member lists stay behind their count
    card.scrollIntoView({ block: 'start' }); card.classList.add('flash');
    card.querySelector('.what').focus({ preventScroll: true }); // keyboard and screen-reader users land on the error they asked for
  }
}
window.addEventListener('scroll', () => { state.scroll[file] = window.scrollY; save(); }, { passive: true });
window.addEventListener('message', ({ data }) => {
  if ('stale' in data) {
    document.body.classList.toggle('stale', data.stale);
    document.querySelectorAll('.card').forEach(c => c.inert = data.stale); // out of the tab order too, not just dimmed
  }
  if ('active' in data) highlight(data.active, true);
});
`;
