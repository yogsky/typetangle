import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EXAMPLE_FILE, EXAMPLE_SOURCE } from "../src/example.ts";
import { worthShowing } from "../src/render.ts";
import { Session } from "../src/session.ts";
import { fileState, languageStatus, statusText, type FileState } from "../src/status.ts";

function analyze(source: string, name = "a.ts") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tt-status-"));
  fs.writeFileSync(path.join(dir, name), source);
  const { explained, errors } = new Session().analyze(path.join(dir, name));
  fs.rmSync(dir, { recursive: true, force: true });
  const shown = explained.filter((e) => worthShowing(e));
  return { explained, errors, state: fileState(shown.length, explained.length, errors) };
}

describe("file state", () => {
  it("a clean file is clean", () => {
    expect(analyze("export const a: number = 1;").state).toEqual({ kind: "clean" });
  });
  it("one plain difference is not called clean", () => {
    const { state } = analyze("export const a: { x: number } = { x: 'no' };");
    expect(state).toEqual({ kind: "simple", count: 1 });
    expect(languageStatus(state).detail).toBe("TypeScript's message is enough for the error here");
  });
  it.each(["export const a = missingName;", "export const a = ;"])("an error that is not a type comparison is not called clean: %s", (source) => {
    const { state } = analyze(source);
    expect(state.kind).toBe("unsupported");
    expect(languageStatus(state).detail).toMatch(/^1 error here TypeTangle doesn't explain|^\d errors here TypeTangle doesn't explain/);
  });
  it("the example has exactly five differences behind one explanation", () => {
    const { explained, errors, state } = analyze(EXAMPLE_SOURCE, EXAMPLE_FILE);
    expect(errors).toBe(1);
    expect(state).toEqual({ kind: "listed", count: 1 });
    expect(explained[0]!.result.issues.map((i) => i.path).sort()).toEqual(["author.email", "author.id", "publishedAt", "variants[].price", "variants[].stock"]);
  });
  it("the example imports nothing", () => {
    expect(EXAMPLE_SOURCE).not.toMatch(/\bimport\b|require\(/);
  });
});

describe("what says so", () => {
  const quiet: FileState[] = [{ kind: "clean" }, { kind: "simple", count: 2 }, { kind: "unsupported", errors: 3 }];
  it("the status bar appears only with something to open, or something broken", () => {
    expect(quiet.map((s) => statusText(s, true))).toEqual([undefined, undefined, undefined]);
    expect(statusText({ kind: "listed", count: 2 })!.text).toContain("2 errors explained");
    expect(statusText({ kind: "listed", count: 2 }, true)!.text).toContain("Open comparison");
    expect(statusText({ kind: "failed" })!.text).toContain("check failed");
  });
  it("the language status always says it is on, why nothing shows, and what to do", () => {
    expect(quiet.map((s) => languageStatus(s))).toEqual([
      { text: "TypeTangle is on", detail: "No type errors in this file", action: "example" },
      { text: "TypeTangle is on", detail: "TypeScript's message is enough for the 2 errors here", action: "example" },
      { text: "TypeTangle is on", detail: "3 errors here TypeTangle doesn't explain", action: "example" },
    ]);
    expect(languageStatus({ kind: "listed", count: 1 })).toEqual({ text: "TypeTangle is on", detail: "1 error explained", action: "open" });
    expect(languageStatus({ kind: "failed" }).text).toContain("check failed");
  });
});

describe("demo file", () => {
  it("examples/08-react-zod.tsx: TypeScript reports one error, TypeTangle three differences", () => {
    const file = path.resolve(import.meta.dirname, "../examples/08-react-zod.tsx");
    const { explained, errors } = new Session().analyze(file);
    expect(errors).toBe(1);
    expect(explained[0]!.result.issues.map((i) => i.path).sort()).toEqual(["initial.author.id", "initial.variants[].price", "initial.variants[].stock"]);
  });
});
