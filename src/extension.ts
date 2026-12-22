import * as fs from "node:fs";
import * as path from "node:path";
import ts from "typescript";
import * as vscode from "vscode";
import { Session } from "./session.ts";
import { formatReport, type Explained } from "./explain.ts";
import { EXAMPLE_FILE, EXAMPLE_SOURCE } from "./example.ts";
import { emptyNote, fileState, statusText, type FileState } from "./status.ts";
import { headline, hoverMarkdown, inlineText, panelHtml, worthShowing, type PanelItem } from "./render.ts";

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
      ? list.map((e) => {
          const line = editor.document.lineAt(editor.document.positionAt(e.start).line);
          return {
            range: new vscode.Range(line.range.end, line.range.end),
            renderOptions: { after: { contentText: `  ◂ ${inlineText(e)}`, color: new vscode.ThemeColor("editorCodeLens.foreground"), fontStyle: "italic" } },
          };
        })
      : [];
    editor.setDecorations(inlineDeco, decorations);
    // While a re-check is pending there is nothing truthful to say yet: keep what was there.
    if (stored(editor.document)) {
      const label = statusText(stateOf(editor.document));
      status.text = label.text;
      status.tooltip = label.tooltip;
      status.show();
    }
    lensEmitter.fire();
    panel.update(editor);
  }

  function refresh(editor: vscode.TextEditor | undefined, delay = 0) {
    if (timer) clearTimeout(timer);
    pending = true;
    timer = setTimeout(() => {
      pending = false;
      if (editor && isTs(editor.document)) compute(editor.document);
      paint(editor);
    }, delay);
  }

  /** The explanation a hover link or the cursor points at, only if it still matches the code. */
  function findHit(file: string | undefined, start: number): Explained | undefined {
    const editor = vscode.window.activeTextEditor;
    if (file) return [...results.values()].filter((r) => r.epoch === epoch).flatMap((r) => r.list).find((e) => e.fileName === file && e.start === start);
    if (!editor) return undefined;
    const offset = editor.document.offsetAt(editor.selection.active);
    return current(editor.document).find((e) => e.ranges.some((r) => offset >= r.start && offset <= r.start + r.length));
  }
  const noHit = () => void vscode.window.showInformationMessage(pending ? "TypeTangle: still re-checking, try again in a moment" : "TypeTangle: put the cursor on an explained error first");

  /** Any edit, revert or close can move or remove what we showed: drop it at once, then re-check the active file. */
  function invalidate(doc: vscode.TextDocument) {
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

  /** Once per install, not once per window: a first step, then never again. */
  async function welcome() {
    if (context.globalState.get<boolean>(WELCOMED)) return;
    await context.globalState.update(WELCOMED, true);
    const pick = await vscode.window.showInformationMessage("TypeTangle is on: hover a big type error to see every difference.", "Try an example");
    if (pick) await tryExample();
  }

  context.subscriptions.push(
    output,
    status,
    inlineDeco,
    vscode.window.registerWebviewViewProvider("typetangle.panel", panel),
    vscode.window.onDidChangeActiveTextEditor((e) => refresh(e, 0)),
    vscode.window.onDidChangeTextEditorSelection((e) => isTs(e.textEditor.document) && panel.update(e.textEditor)),
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (!isTs(e.document) || e.contentChanges.length === 0) return;
      syncText(e.document);
      invalidate(e.document);
    }),
    vscode.workspace.onDidCloseTextDocument((doc) => {
      if (!isTs(doc)) return;
      session.setText(doc.fileName, undefined);
      results.delete(doc.uri.toString());
      invalidate(doc);
    }),
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (isTs(doc)) syncText(doc);
      refresh(vscode.window.activeTextEditor, 0);
    }),
    vscode.workspace.onDidChangeConfiguration((e) => e.affectsConfiguration("typetangle") && (e.affectsConfiguration("typetangle.minDifferences") ? refresh(vscode.window.activeTextEditor, 0) : paint(vscode.window.activeTextEditor))),
    vscode.workspace.createFileSystemWatcher("**/tsconfig*.json").onDidChange(() => {
      session.reset();
      refresh(vscode.window.activeTextEditor, 0);
    }),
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
    vscode.commands.registerCommand("typetangle.showPanel", () => vscode.commands.executeCommand("typetangle.panel.focus")),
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
        const hit = current(doc).find((e) => e.ranges.some((r) => offset >= r.start && offset <= r.start + r.length));
        if (!hit) return undefined;
        const projectTs = projectTsVersion(doc.uri.fsPath);
        const versionNote =
          projectTs && minor(projectTs) !== minor(ts.version)
            ? `\n\n_This project uses TypeScript ${projectTs}; TypeTangle analyses with ${ts.version}, so in rare cases the two can differ._`
            : "";
        const md = new vscode.MarkdownString(hoverMarkdown(hit, offset) + versionNote);
        md.supportHtml = true;
        md.supportThemeIcons = true;
        md.isTrusted = { enabledCommands: ["typetangle.showPanel", "typetangle.goto", "typetangle.copyReport", "typetangle.reportIssue"] };
        return new vscode.Hover(md);
      },
    }),
    vscode.languages.registerCodeLensProvider(LANGS, {
      onDidChangeCodeLenses: lensEmitter.event,
      provideCodeLenses(doc) {
        if (!config().get<boolean>("codeLens", false)) return [];
        return current(doc).map((e) => {
          const pos = doc.positionAt(e.start);
          return new vscode.CodeLens(new vscode.Range(pos.line, 0, pos.line, 0), {
            title: `$(search) TypeTangle: ${headline(e)}`,
            command: "typetangle.showPanel",
          });
        });
      },
    }),
  );

  refresh(vscode.window.activeTextEditor, 0);
  void welcome();
}

export function deactivate() {}

class PanelProvider implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;
  private editor: vscode.TextEditor | undefined;
  private rendered = "";
  private generation = 0;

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
    view.webview.options = { enableScripts: true };
    view.webview.onDidReceiveMessage((msg: { gen?: number; line?: number; goto?: { file: string; start: number }; example?: boolean }) => {
      if (msg.example) return this.example();
      // Ignore clicks on a rendering that no longer matches the code.
      if (msg.gen !== this.generation || !this.editor || !this.stored(this.editor.document)) return;
      if (msg.goto) this.goto(msg.goto.file, msg.goto.start);
      else if (this.editor && msg.line !== undefined) this.jump(this.editor.document, new vscode.Position(msg.line, 0));
    });
    this.update(this.editor ?? vscode.window.activeTextEditor);
  }

  update(editor: vscode.TextEditor | undefined) {
    this.editor = editor;
    if (!this.view) return;
    const doc = editor?.document;
    const found = doc ? this.stored(doc) : [];
    const list = found ?? [];
    const cursor = editor ? editor.document.offsetAt(editor.selection.active) : -1;
    const items: PanelItem[] = list.map((e, index) => ({
      explained: e,
      codeLine: doc!.lineAt(doc!.positionAt(e.start).line).text,
      active: e.ranges.some((r) => cursor >= r.start && cursor <= r.start + r.length),
      index,
      lineAt: (loc) => doc!.positionAt(loc.start).line + 1,
    }));
    const body = found
      ? panelHtml(items, doc ? vscode.workspace.asRelativePath(doc.uri) : "a TypeScript file, or try the example", doc ? emptyNote(this.stateOf(doc)) : "Open")
      : `<p style="color:var(--vscode-descriptionForeground)">TypeTangle is re-checking…</p>`;
    const lines = JSON.stringify(list.map((e) => doc!.positionAt(e.start).line));
    // Re-rendering drops keyboard focus, so only do it when something actually changed.
    if (body + lines === this.rendered) return;
    this.rendered = body + lines;
    const gen = ++this.generation;
    const nonce = Math.random().toString(36).slice(2);
    this.view.webview.html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'"></head><body>${body}<script nonce="${nonce}">
const vscode = acquireVsCodeApi(); const lines = ${lines};
document.querySelectorAll('.goto').forEach(a => a.addEventListener('click', () => vscode.postMessage({ gen: ${gen}, goto: { file: a.dataset.file, start: +a.dataset.start } })));
document.querySelectorAll('.jump').forEach(a => a.addEventListener('click', () => vscode.postMessage({ gen: ${gen}, line: lines[+a.dataset.index] })));
document.querySelectorAll('.example').forEach(a => a.addEventListener('click', () => vscode.postMessage({ example: true })));
const active = document.querySelector('.card.active'); if (active) active.scrollIntoView({ block: 'nearest' });
</script></body></html>`;
  }
}
