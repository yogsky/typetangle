/** Runs the extension's own analyzer (src/) over one in-memory file. Nothing here reads the disk or the network. */
import ts from "typescript";
import types from "virtual:types";
import { explainAll } from "../src/explain.ts";
import { panelHtml, worthShowing, type PanelItem } from "../src/render.ts";
import { emptyNote, fileState } from "../src/status.ts";
import type { Request, Response } from "./protocol.ts";

// Belt and braces: the page's Content-Security-Policy does not reach into a worker, so take the network away here.
for (const api of ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "WebTransport", "importScripts"]) {
  Object.defineProperty(globalThis, api, { value: undefined, configurable: false, writable: false });
}

const FILE = "/w/example.tsx";
const files: Record<string, string> = types;
const dirs = new Set<string>(["/"]);
for (const f of [...Object.keys(files), FILE]) {
  for (let d = f.slice(0, f.lastIndexOf("/")); d; d = d.slice(0, d.lastIndexOf("/"))) dirs.add(d);
}
const options: ts.CompilerOptions = {
  strict: true, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler, noEmit: true, types: [], skipLibCheck: true,
  lib: ["lib.es2022.d.ts", "lib.dom.d.ts"],
};
const parsed = new Map<string, ts.SourceFile>(); // the type declarations never change: parse each once
let previous: ts.Program | undefined;

function analyze(code: string) {
  const read = (f: string) => (f === FILE ? code : files[f]);
  const host: ts.CompilerHost = {
    getSourceFile: (f, version) => {
      if (f !== FILE && parsed.has(f)) return parsed.get(f);
      const text = read(f);
      if (text === undefined) return undefined;
      const sf = ts.createSourceFile(f, text, version, true);
      if (f !== FILE) parsed.set(f, sf);
      return sf;
    },
    getDefaultLibFileName: () => "/lib/lib.d.ts",
    getDefaultLibLocation: () => "/lib",
    writeFile: () => {},
    getCurrentDirectory: () => "/w",
    getCanonicalFileName: (f) => f,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n",
    fileExists: (f) => read(f) !== undefined,
    readFile: read,
    directoryExists: (d) => dirs.has(d.replace(/(.)\/+$/, "$1")), // TypeScript asks about "dir/" for an import of "./"
    getDirectories: () => [],
    realpath: (f) => f,
  };
  const program = ts.createProgram([FILE], options, host, previous);
  previous = program;
  const sf = program.getSourceFile(FILE)!;
  const diagnostics = [...program.getSyntacticDiagnostics(sf), ...program.getSemanticDiagnostics(sf)].map((d) => ({
    line: sf.getLineAndCharacterOfPosition(d.start ?? 0).line + 1,
    code: d.code,
    message: ts.flattenDiagnosticMessageText(d.messageText, "\n"),
  }));
  const explained = explainAll(program, sf);
  const lines = code.split("\n");
  const items: PanelItem[] = explained.map((e, index) => ({
    explained: e,
    codeLine: lines[e.line - 1] ?? "",
    active: false,
    index,
    lineAt: (loc) => sf.getLineAndCharacterOfPosition(loc.start).line + 1,
  }));
  const state = fileState(explained.length, explained.length, diagnostics.length);
  return {
    diagnostics,
    panel: items.length ? panelHtml(items, "example.tsx") : undefined,
    differences: explained.reduce((n, e) => n + e.result.issues.length, 0),
    quietInEditor: explained.length > 0 && !explained.some((e) => worthShowing(e)),
    note: state.kind === "clean" ? "No type errors 🎉" : state.kind === "unsupported" ? `${emptyNote(state)} this code.` : "",
  };
}

const send = (message: Response) => self.postMessage(message);
self.onmessage = (event: MessageEvent<Request>) => {
  const { id, code } = event.data;
  try {
    send({ type: "result", id, ...analyze(code) });
  } catch (err) {
    send({ type: "error", id, message: (err as Error).message });
  }
};
send({ type: "ready", tsVersion: ts.version });
