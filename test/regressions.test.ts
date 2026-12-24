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
    ["one union member", `declare const rest: { name: string } | { other: number };\n`],
    ["an index signature", `declare const rest: Record<string, any>;\n`],
  ])("stays quiet about earlier attributes when the spread is %s", (_label, decl) => {
    const got = jsx(`<Widget name={123} age={1} active={true} {...rest} />`, decl);
    expect(got.filter((g) => g.startsWith("name|"))).toEqual([]);
  });
});

/** What arrives through `{...props}` is compared like what is written out. */
describe("JSX spread values", () => {
  it("lists what a spread gets wrong, and what nothing provides", () => {
    expect(jsx(`<Widget {...rest} />`, `declare const rest: { name: number; age: string };\n`)).toEqual(["active|missing", "age|wrong-type", "name|wrong-type"]);
  });
  it("points at the property the spread has it from", () => {
    const text = `${HEAD}interface Rest { name: number; age: number; active: boolean }\ndeclare const rest: Rest;\nexport const x = <Widget {...rest} />;\n`;
    const { program, fileNames } = virtualProgram({ "jsx.tsx": text });
    const at = explainAll(program, program.getSourceFile(fileNames[0]!)!)[0]!.result.issues[0]!.source!;
    expect(text.slice(at.start, at.end)).toContain("name");
    expect(at.start).toBeGreaterThan(text.indexOf("interface Rest"));
  });
  it("an optional property only might replace what was there, so TypeScript wants both to fit", () => {
    expect(jsx(`<Widget name={123} age={1} active={true} {...rest} />`, `declare const rest: { name?: string };\n`)).toEqual(["name|wrong-type"]);
    expect(jsx(`<Widget name="a" age={1} active={true} {...rest} />`, `declare const rest: { name?: number };\n`)).toEqual(["name|wrong-type"]);
    expect(jsx(`<Widget name="a" age="1" active={true} {...rest} />`, `declare const rest: { name?: string };\n`)).toEqual(["age|wrong-type"]);
  });
  it("a prop that only an optional property provides may be undefined", () => {
    expect(jsx(`<Widget age={1} active={true} {...rest} />`, `declare const rest: { name?: string };\n`)).toEqual(["name|maybe-undefined"]);
  });
  it("null is not undefined: it stays wrong when the property is optional", () => {
    expect(jsx(`<Widget name="a" age={1} active={true} {...rest} />`, `declare const rest: { name?: string | null };\n`)).toEqual(["name|wrong-type"]);
  });
  it("children between the tags replace those of the spread", () => {
    const before = `declare function Box(p: { size: number; children: string }): any;\ndeclare const rest: { size: string; children: number };\n`;
    expect(jsx(`<Box {...rest}>text</Box>`, before)).toEqual(["size|wrong-type"]);
  });
  it("does not claim a prop is missing when a spread cannot be listed", () => {
    expect(jsx(`<Widget name={1} {...rest} />`, `declare const rest: { age: number } | { age: number; active: boolean };\n`)).toEqual(["name|wrong-type"]);
  });
});

describe("panel navigation", () => {
  const { program, fileNames } = virtualProgram({ "p.ts": `type T = { a: { b: number }; c: string };\nexport const v: T = { a: { b: "1" }, c: 2 };\n` });
  const explained = explainAll(program, program.getSourceFile(fileNames[0]!)!)[0]!;
  const out = panelHtml([{ explained, codeLine: "export const v", active: true, index: 0 }], "p.ts");
  it("can be reached with the keyboard, with a visible focus ring", () => {
    expect(out).toMatch(/<button type="button" class="jump"/);
    expect(out).toMatch(/<span role="link" tabindex="0" class="goto"/);
    expect(out).not.toMatch(/<a [^>]*class="(goto|jump)/);
    expect(out).toContain("button:focus-visible,[role=link]:focus-visible");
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
  it("uses the referenced config that has the file, as in a Vite project", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tt-"));
    const write = (name: string, text: unknown) => {
      fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
      fs.writeFileSync(path.join(dir, name), typeof text === "string" ? text : JSON.stringify(text));
      return path.join(dir, name);
    };
    write("tsconfig.json", { files: [], references: [{ path: "./tsconfig.node.json" }, { path: "./tsconfig.app.json" }] });
    write("tsconfig.node.json", { compilerOptions: { strict: false, types: [] }, include: ["*.config.ts"] });
    write("tsconfig.app.json", { compilerOptions: { strict: true, types: [] }, include: ["src"] });
    const source = "declare const s: { a: string | undefined; b: number | null };\nexport const t: { a: string; b: number } = s;\n";
    const loose = write("vite.config.ts", source);
    const app = write("src/app.ts", source);
    const session = new Session();
    expect(session.explain(app)[0]?.result.issues.map((i) => i.kind)).toEqual(["maybe-undefined", "maybe-undefined"]);
    expect(session.explain(loose)).toHaveLength(0); // the other config is not strict
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe("a union tried member by member at every level", () => {
  const nested = (depth: number) => {
    const variants = Array.from({ length: 6 }, (_, i) => `{ n${i}?: 1; kid: E | null; v: number }`).join(" | ");
    const value = (k: number): string => (k ? `{ kid: ${value(k - 1)}; v: 1 }` : `{ kid: null; v: "x" }`);
    const { program } = virtualProgram({ "deep.ts": `type E = ${variants};\nexport const e: E = ${value(depth)};\n` });
    return explainAll(program)[0]!.result;
  };
  it("finds the one leaf when it is not too deep", () => {
    expect(nested(3)).toMatchObject({ incomplete: false, issues: [{ path: "kid.kid.kid.v", kind: "wrong-type" }] });
  });
  it("stops at a shared limit, and says so, instead of taking six times longer per level", () => {
    const result = nested(12); // 6^12 comparisons without the limit
    expect(result.incomplete).toBe(true);
    expect(result.issues.length).toBeGreaterThan(0);
  });
});
