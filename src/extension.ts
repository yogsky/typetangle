import * as fs from "node:fs";
import * as path from "node:path";
import ts from "typescript";
import * as vscode from "vscode";
import { Session } from "./session.ts";
import { formatReport, type Explained } from "./explain.ts";
import { headline, hoverMarkdown, inlineText, panelHtml, worthShowing, type PanelItem } from "./render.ts";

const LANGS = ["typescript", "typescriptreact"];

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
  const results = new Map<string, Explained[]>();
  const output = vscode.window.createOutputChannel("TypeTangle");
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 0);
  status.command = "typetangle.showPanel";
  const inlineDeco = vscode.window.createTextEditorDecorationType({ after: { margin: "0 0 0 2em" } });
  const lensEmitter = new vscode.EventEmitter<void>();
  const panel = new PanelProvider(results, (doc, pos) => reveal(doc, pos), (file, start) => void goto(file, start));
  let timer: ReturnType<typeof setTimeout> | undefined;

  const config = () => vscode.workspace.getConfiguration("typetangle");
  const isTs = (d: vscode.TextDocument) => LANGS.includes(d.languageId) && d.uri.scheme === "file";

  function compute(doc: vscode.TextDocument) {
    const t0 = Date.now();
    try {
      session.setText(doc.fileName, doc.getText());
      const min = config().get<number>("minDifferences", 2);
      results.set(doc.uri.toString(), session.explain(doc.fileName).filter((e) => worthShowing(e, min)));
    } catch (err) {
      results.set(doc.uri.toString(), []);
      output.appendLine(`TypeTangle failed on ${doc.fileName}: ${(err as Error).stack ?? err}`);
    }
    output.appendLine(`${doc.fileName}: ${results.get(doc.uri.toString())!.length} explained in ${Date.now() - t0}ms`);
  }

  function paint(editor: vscode.TextEditor | undefined) {
    if (!editor || !isTs(editor.document)) {
      status.hide();
      panel.update(undefined);
      return;
    }
    const list = results.get(editor.document.uri.toString()) ?? [];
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
    status.text = list.length ? `$(search) TypeTangle: ${list.length} explained` : `$(check) TypeTangle`;
    status.tooltip = list.length ? "Open the TypeTangle panel" : "Nothing to untangle in this file";
    status.show();
    lensEmitter.fire();
    panel.update(editor);
  }

  function refresh(editor: vscode.TextEditor | undefined, delay = 0) {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      if (editor && isTs(editor.document)) compute(editor.document);
      paint(editor);
    }, delay);
  }

  async function goto(file: string, start: number) {
    const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(file));
    const pos = doc.positionAt(start);
    await vscode.window.showTextDocument(doc, { selection: new vscode.Range(pos, pos), preview: true });
  }

  function reveal(doc: vscode.TextDocument, pos: vscode.Position) {
    void vscode.window.showTextDocument(doc, { selection: new vscode.Range(pos, pos), preserveFocus: false });
  }

  context.subscriptions.push(
    output,
    status,
    inlineDeco,
    vscode.window.registerWebviewViewProvider("typetangle.panel", panel),
    vscode.window.onDidChangeActiveTextEditor((e) => refresh(e, 0)),
    vscode.window.onDidChangeTextEditorSelection((e) => panel.update(e.textEditor)),
    vscode.workspace.onDidChangeTextDocument((e) => {
      const editor = vscode.window.activeTextEditor;
      if (editor && e.document === editor.document && isTs(e.document)) refresh(editor, 500);
    }),
    vscode.workspace.onDidSaveTextDocument(() => refresh(vscode.window.activeTextEditor, 0)),
    vscode.workspace.onDidChangeConfiguration((e) => e.affectsConfiguration("typetangle") && (e.affectsConfiguration("typetangle.minDifferences") ? refresh(vscode.window.activeTextEditor, 0) : paint(vscode.window.activeTextEditor))),
    vscode.workspace.createFileSystemWatcher("**/tsconfig*.json").onDidChange(() => {
      session.reset();
      refresh(vscode.window.activeTextEditor, 0);
    }),
    vscode.commands.registerCommand("typetangle.goto", (file: string, start: number) => goto(file, start)),
    vscode.commands.registerCommand("typetangle.copyReport", async (file: string, start: number) => {
      const editor = vscode.window.activeTextEditor;
      const offset = editor ? editor.document.offsetAt(editor.selection.active) : -1;
      const hit = file
        ? [...results.values()].flat().find((e) => e.fileName === file && e.start === start)
        : (editor ? results.get(editor.document.uri.toString()) ?? [] : []).find((e) => e.ranges.some((r) => offset >= r.start && offset <= r.start + r.length));
      if (!hit) return void vscode.window.showInformationMessage("TypeTangle: put the cursor on an explained error first");
      await vscode.env.clipboard.writeText(formatReport(hit));
      void vscode.window.setStatusBarMessage("TypeTangle: report copied", 3000);
    }),
    vscode.commands.registerCommand("typetangle.reportIssue", async (file: string, start: number) => {
      const editor = vscode.window.activeTextEditor;
      const offset = editor ? editor.document.offsetAt(editor.selection.active) : -1;
      const hit = file
        ? [...results.values()].flat().find((e) => e.fileName === file && e.start === start)
        : (editor ? results.get(editor.document.uri.toString()) ?? [] : []).find((e) => e.ranges.some((r) => offset >= r.start && offset <= r.start + r.length));
      if (!hit) return void vscode.window.showInformationMessage("TypeTangle: put the cursor on an explained error first");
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
      const bugs = (context.extension.packageJSON as { bugs?: { url?: string } }).bugs?.url;
      if (!bugs) return void vscode.window.showInformationMessage("TypeTangle: report copied. Paste it into your bug report.");
      // Opens a pre-filled form in the browser; nothing is sent until the person submits it.
      const url = `${bugs.replace(/\/$/, "")}/new?title=${encodeURIComponent("Bad explanation")}&body=${encodeURIComponent(body.slice(0, 5000))}`;
      await vscode.env.openExternal(vscode.Uri.parse(url));
    }),
    vscode.commands.registerCommand("typetangle.showPanel", () => vscode.commands.executeCommand("typetangle.panel.focus")),
    vscode.commands.registerCommand("typetangle.refresh", () => {
      session.reset();
      refresh(vscode.window.activeTextEditor, 0);
    }),
    vscode.languages.registerHoverProvider(LANGS, {
      provideHover(doc, pos) {
        const offset = doc.offsetAt(pos);
        const hit = (results.get(doc.uri.toString()) ?? []).find((e) => e.ranges.some((r) => offset >= r.start && offset <= r.start + r.length));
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
        return (results.get(doc.uri.toString()) ?? []).map((e) => {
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
}

export function deactivate() {}

class PanelProvider implements vscode.WebviewViewProvider {
  private view: vscode.WebviewView | undefined;
  private editor: vscode.TextEditor | undefined;

  constructor(
    private results: Map<string, Explained[]>,
    private jump: (doc: vscode.TextDocument, pos: vscode.Position) => void,
    private goto: (file: string, start: number) => void,
  ) {}

  resolveWebviewView(view: vscode.WebviewView) {
    this.view = view;
    view.webview.options = { enableScripts: true };
    view.webview.onDidReceiveMessage((msg: { line?: number; goto?: { file: string; start: number } }) => {
      if (msg.goto) this.goto(msg.goto.file, msg.goto.start);
      else if (this.editor && msg.line !== undefined) this.jump(this.editor.document, new vscode.Position(msg.line, 0));
    });
    this.update(this.editor ?? vscode.window.activeTextEditor);
  }

  update(editor: vscode.TextEditor | undefined) {
    this.editor = editor;
    if (!this.view) return;
    const doc = editor?.document;
    const list = doc ? (this.results.get(doc.uri.toString()) ?? []) : [];
    const cursor = editor ? editor.document.offsetAt(editor.selection.active) : -1;
    const items: PanelItem[] = list.map((e, index) => ({
      explained: e,
      codeLine: doc!.lineAt(doc!.positionAt(e.start).line).text,
      active: e.ranges.some((r) => cursor >= r.start && cursor <= r.start + r.length),
      index,
      lineAt: (loc) => doc!.positionAt(loc.start).line + 1,
    }));
    const nonce = Math.random().toString(36).slice(2);
    const body = panelHtml(items, doc ? vscode.workspace.asRelativePath(doc.uri) : "no file");
    const lines = JSON.stringify(list.map((e) => doc!.positionAt(e.start).line));
    this.view.webview.html = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'"></head><body>${body}<script nonce="${nonce}">
const vscode = acquireVsCodeApi(); const lines = ${lines};
document.querySelectorAll('a.goto').forEach(a => a.addEventListener('click', () => vscode.postMessage({ goto: { file: a.dataset.file, start: +a.dataset.start } })));
document.querySelectorAll('.jump').forEach(a => a.addEventListener('click', () => vscode.postMessage({ line: lines[+a.dataset.index] })));
const active = document.querySelector('.card.active'); if (active) active.scrollIntoView({ block: 'nearest' });
</script></body></html>`;
  }
}
