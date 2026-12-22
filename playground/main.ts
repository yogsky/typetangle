import example from "./example.tsx.txt";
import { fixNext } from "./fixes.ts";
import type { Request, Response } from "./protocol.ts";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const editor = $<HTMLTextAreaElement>("code");
const native = $("native");
const frame = $<HTMLIFrameElement>("panel");
const note = $("note");
const summary = $("summary");
const status = $("status");
const fixButton = $<HTMLButtonElement>("fix");

const MAX_CODE = 20_000;
const TIMEOUT_MS = 20_000;
let worker: Worker | undefined;
let latest = 0;
let debounce: number | undefined;
let watchdog: number | undefined;

/** Stale results must never sit next to newer code. */
function busy(message: string) {
  status.textContent = message;
  status.hidden = false;
  document.body.classList.add("busy");
}
function done() {
  clearTimeout(watchdog);
  status.hidden = true;
  document.body.classList.remove("busy");
}
function fail(message: string) {
  done();
  native.textContent = "";
  summary.textContent = "";
  frame.hidden = true;
  note.hidden = false;
  note.textContent = message;
}

function start() {
  try {
    worker = new Worker("worker.js");
  } catch {
    return fail("This browser could not start the analyzer.");
  }
  worker.onerror = () => {
    restart();
    fail("The analyzer failed to load or crashed. Edit the code to try again.");
  };
  worker.onmessage = (event: MessageEvent<Response>) => {
    const message = event.data;
    if (message.type === "ready") {
      $("version").textContent = `TypeScript ${message.tsVersion}`;
      return;
    }
    if (message.id !== latest) return;
    if (message.type === "error") return fail(`Could not analyse this code: ${message.message}`);
    done();
    show(message);
  };
}
function restart() {
  worker?.terminate();
  worker = undefined;
}

function show(result: Extract<Response, { type: "result" }>) {
  native.replaceChildren(
    ...result.diagnostics.slice(0, 20).map((d) => {
      const item = document.createElement("li");
      const where = document.createElement("button");
      where.type = "button";
      where.textContent = `line ${d.line} · TS${d.code}`;
      where.onclick = () => selectLine(d.line);
      const text = document.createElement("pre");
      text.textContent = d.message;
      item.append(where, text);
      return item;
    }),
  );
  if (!result.diagnostics.length) native.textContent = "No errors.";
  summary.textContent = result.differences ? `${result.differences} difference${result.differences === 1 ? "" : "s"}` : "";
  note.textContent = result.quietInEditor ? "Only one difference: in VS Code, TypeTangle stays quiet here by default." : result.note;
  note.hidden = !note.textContent;
  frame.hidden = !result.panel;
  if (result.panel) frame.srcdoc = result.panel;
}

function selectLine(line: number) {
  const lines = editor.value.split("\n");
  const from = lines.slice(0, line - 1).join("\n").length + (line > 1 ? 1 : 0);
  editor.focus();
  editor.setSelectionRange(from, from + (lines[line - 1]?.length ?? 0));
  editor.scrollTop = Math.max(0, (line - 4) * parseFloat(getComputedStyle(editor).lineHeight));
}

// The panel is the extension's own HTML. It runs no scripts; the page wires its buttons up from outside.
frame.addEventListener("load", () => {
  const doc = frame.contentDocument;
  if (!doc) return;
  doc.querySelectorAll<HTMLElement>(".goto, .jump").forEach((button) =>
    button.addEventListener("click", () => {
      const offset = Number(button.dataset.start);
      if (button.dataset.file === "/w/example.tsx") selectLine(editor.value.slice(0, offset).split("\n").length);
      else if (button.classList.contains("jump")) selectLine(Number(/\d+/.exec(button.textContent ?? "")?.[0] ?? 1));
    }),
  );
  const fit = () => (frame.style.height = `${doc.documentElement.scrollHeight}px`);
  fit();
  doc.querySelectorAll("details").forEach((d) => d.addEventListener("toggle", fit));
});

function run() {
  fixButton.disabled = fixNext(editor.value) === undefined;
  if (editor.value.length > MAX_CODE) return fail("That is more than this demo handles. Try the VS Code extension on real files.");
  if (!worker) start();
  if (!worker) return;
  const request: Request = { id: ++latest, code: editor.value };
  worker.postMessage(request);
  clearTimeout(watchdog);
  watchdog = window.setTimeout(() => {
    restart();
    fail("That took too long, so the analyzer was stopped. Edit the code to try again.");
  }, TIMEOUT_MS);
}

function changed() {
  latest++; // anything in flight is now out of date
  busy("Checking…");
  clearTimeout(debounce);
  clearTimeout(watchdog);
  debounce = window.setTimeout(run, 400);
}

editor.addEventListener("input", changed);
fixButton.addEventListener("click", () => {
  const next = fixNext(editor.value);
  if (next !== undefined) {
    editor.value = next;
    changed();
  }
});
$("reset").addEventListener("click", () => {
  editor.value = example;
  changed();
});

editor.value = example;
busy("Loading TypeScript…");
run();
