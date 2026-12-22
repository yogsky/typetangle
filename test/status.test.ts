import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EXAMPLE_FILE, EXAMPLE_SOURCE } from "../src/example.ts";
import { worthShowing } from "../src/render.ts";
import { Session } from "../src/session.ts";
import { fileState, statusText } from "../src/status.ts";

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
    expect(statusText(state).text).toContain("TS message covers it");
    expect(statusText(state).tooltip).toContain("minDifferences");
  });
  it.each(["export const a = missingName;", "export const a = ;"])("an error that is not a type comparison is not called clean: %s", (source) => {
    const { state } = analyze(source);
    expect(state.kind).toBe("unsupported");
    expect(statusText(state).tooltip).toContain("Problems");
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

describe("demo file", () => {
  it("examples/08-react-zod.tsx: TypeScript reports one error, TypeTangle three differences, same code as the playground", () => {
    const file = path.resolve(import.meta.dirname, "../examples/08-react-zod.tsx");
    const { explained, errors } = new Session().analyze(file);
    expect(errors).toBe(1);
    expect(explained[0]!.result.issues.map((i) => i.path).sort()).toEqual(["initial.author.id", "initial.variants[].price", "initial.variants[].stock"]);
    expect(fs.readFileSync(file, "utf8")).toBe(fs.readFileSync(path.resolve(import.meta.dirname, "../playground/example.tsx.txt"), "utf8"));
  });
});
