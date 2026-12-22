import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { virtualProgram, explainAll } from "../src/explain.ts";
import { panelHtml } from "../src/render.ts";
import { Session } from "../src/session.ts";

const HEAD = `declare function Widget(p: { name: string; age: number; active: boolean }): any;\n`;

/** "path|kind" of every problem reported for one JSX expression. */
function jsx(expr: string, before = ""): string[] {
  const { program, fileNames } = virtualProgram({ "jsx.tsx": `${HEAD}${before}export const x = ${expr};\n` });
  return explainAll(program, program.getSourceFile(fileNames[0]!)!).flatMap((e) => e.result.issues.map((i) => `${i.path}|${i.kind}`)).sort();
}

describe("JSX spread overrides", () => {
  it("does not blame an attribute that a later spread overrides", () => {
    expect(jsx(`<Widget name={123} {...{ name: "correct" }} age={"x"} active={"x"} />`)).toEqual(["active|wrong-type", "age|wrong-type"]);
  });
  it("still blames an attribute that comes after the spread", () => {
    expect(jsx(`<Widget {...{ name: "a" }} name={123} age={"x"} active={true} />`)).toEqual(["age|wrong-type", "name|wrong-type"]);
  });
  it("keeps blaming when the later spread cannot contain the prop", () => {
    expect(jsx(`<Widget name={123} {...{ active: true }} age={"x"} />`)).toEqual(["age|wrong-type", "name|wrong-type"]);
  });
  it.each([
    ["any", `declare const rest: any;\n`],
    ["an optional property", `declare const rest: { name?: string };\n`],
    ["one union member", `declare const rest: { name: string } | { other: number };\n`],
    ["an index signature", `declare const rest: Record<string, any>;\n`],
  ])("stays quiet about earlier attributes when the spread is %s", (_label, decl) => {
    const got = jsx(`<Widget name={123} age={1} active={true} {...rest} />`, decl);
    expect(got.filter((g) => g.startsWith("name|"))).toEqual([]);
  });
});

describe("panel navigation", () => {
  const { program, fileNames } = virtualProgram({ "p.ts": `type T = { a: { b: number }; c: string };\nexport const v: T = { a: { b: "1" }, c: 2 };\n` });
  const explained = explainAll(program, program.getSourceFile(fileNames[0]!)!)[0]!;
  const out = panelHtml([{ explained, codeLine: "export const v", active: true, index: 0 }], "p.ts");
  it("uses real buttons, which the keyboard can reach, with a visible focus ring", () => {
    expect(out).toMatch(/<button type="button" class="jump"/);
    expect(out).toMatch(/<button type="button" class="goto"/);
    expect(out).not.toMatch(/<a [^>]*class="(goto|jump)/);
    expect(out).toContain("button:focus-visible");
  });
});

describe("Session overlay", () => {
  it("returns to the file on disk when unsaved text is dropped", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tt-"));
    const dep = path.join(dir, "dep.ts");
    const main = path.join(dir, "main.ts");
    fs.writeFileSync(dep, "export type T = { a: number; b: number };\n");
    fs.writeFileSync(main, `import type { T } from "./dep";\nexport const o: T = { a: 1, b: 2 };\n`);
    const session = new Session();
    expect(session.explain(main)).toHaveLength(0);
    session.setText(dep, "export type T = { a: string; b: string };\n");
    expect(session.explain(main)).toHaveLength(1);
    session.setText(dep, undefined);
    expect(session.explain(main)).toHaveLength(0);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
