/** Typechecks, builds, then drives the BUILT worker in a bare sandbox that has no network, disk or process access at all. */
import assert from "node:assert";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import zlib from "node:zlib";
import { fixNext } from "./fixes.ts";

const here = import.meta.dirname;
const run = (args) => execFileSync(process.execPath, args, { stdio: "inherit", cwd: path.resolve(here, "..") });
run(["node_modules/typescript/bin/tsc", "--noEmit", "-p", "playground/tsconfig.json"]);
run(["playground/build.mjs"]);

const dist = path.join(here, "dist");
const messages = [];
const sandbox = { postMessage: (m) => messages.push(m) };
sandbox.self = sandbox;
// eval and new Function throw inside this context.
vm.createContext(sandbox, { codeGeneration: { strings: false, wasm: false } });
vm.runInContext(fs.readFileSync(path.join(dist, "worker.js"), "utf8"), sandbox);
assert.strictEqual(messages.at(-1)?.type, "ready");

let id = 0;
const analyze = (code) => {
  sandbox.onmessage({ data: { id: ++id, code } });
  const result = messages.at(-1);
  assert.strictEqual(result.type, "result", result.message);
  return result;
};
const visible = (html) => (html ?? "").replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<wbr>|<\/?span[^>]*>/g, "").replace(/<[^>]*>/g, " ");

let code = fs.readFileSync(path.join(here, "example.tsx.txt"), "utf8");
let result = analyze(code);
assert.strictEqual(result.differences, 3);
assert.strictEqual(result.diagnostics.length, 1);
assert.match(result.diagnostics[0].message, /author\.id/);
assert.doesNotMatch(result.diagnostics[0].message.split("\n").slice(1).join(), /price|stock/, "TypeScript explains only the first mismatch");
for (const word of ["price", "stock", "author"]) assert(visible(result.panel).includes(word), `panel mentions ${word}`);

// Each fix changes BOTH results.
for (const expected of [2, 1, 0]) {
  const before = result;
  code = fixNext(code);
  result = analyze(code);
  assert.strictEqual(result.differences, expected);
  assert.notDeepStrictEqual(result.diagnostics, before.diagnostics);
  assert.notStrictEqual(result.panel, before.panel);
}
assert.strictEqual(fixNext(code), undefined);
assert.strictEqual(result.diagnostics.length, 0);
assert.match(result.note, /No type errors/);

assert.match(analyze("const a = ;").note, /doesn't explain/);
assert.match(analyze("import x from 'lodash'; export { x };").diagnostics[0].message, /Cannot find module/);
assert.match(analyze("").note, /No type errors/);
assert(analyze("export const a: { x: number } = { x: 'no' };").quietInEditor);
assert.strictEqual(analyze("import { useState } from 'react'; export function A() { const [n] = useState(1); return <b>{n}</b>; }").diagnostics.length, 0, "react types resolve");

// The page itself must have no way to talk to a server.
const html = fs.readFileSync(path.join(dist, "index.html"), "utf8");
assert.match(html, /default-src 'none'/);
assert.doesNotMatch(html, /connect-src|unsafe-eval|<script(?![^>]*src="main\.js")/);
const main = fs.readFileSync(path.join(dist, "main.js"), "utf8");
assert.doesNotMatch(main, /\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|localStorage|document\.cookie|\beval\s*\(|new Function/);

const size = ["index.html", "style.css", "main.js", "worker.js"].reduce((n, f) => n + zlib.gzipSync(fs.readFileSync(path.join(dist, f))).length, 0);
console.log(`playground check: OK  (3 → 2 → 1 → 0, edge cases, no network APIs; ${(size / 1e6).toFixed(2)} MB gzipped)`);
