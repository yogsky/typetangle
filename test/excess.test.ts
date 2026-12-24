import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import ts from "typescript";
import { afterAll, describe, expect, it } from "vitest";
import { formatReport, type Explained } from "../src/explain.ts";
import { headline, hoverMarkdown, panelHtml, plainTitle, summarize, worthShowing } from "../src/render.ts";
import { Session } from "../src/session.ts";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tt-excess-"));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
const session = new Session();
const explain = (source: string) => {
  const file = path.join(dir, `e${n++}.ts`);
  fs.writeFileSync(file, source);
  return session.explain(file);
};
const one = (source: string) => {
  const list = explain(source);
  expect(list).toHaveLength(1);
  return list[0]!;
};
const rows = (e: Explained) => e.result.issues.map((i) => `${i.path}|${i.kind}`);
const panel = (e: Explained) => panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], "x.ts").replace(/<style>[\s\S]*<\/style>/, "");

const FIT = "interface Fit { width: number; height: number; text: string }\ndeclare const m: { size: { width: number; height: number } };\n";

describe("properties the target does not have", () => {
  it("a spread may bring any property: TypeScript accepts it, so it is no mismatch", () => {
    expect(rows(one(`${FIT}export const f: Fit = { text: "", ...m };`))).toEqual(["width|missing", "height|missing"]);
  });
  it("one written in the literal is rejected, also beside a spread", () => {
    expect(rows(one(`${FIT}export const f: Fit = { ...m, text: "", colour: 1 };`))).toEqual(["width|missing", "height|missing", "colour|unknown-prop"]);
  });
  it("written, then replaced by a spread: it is the spread's, and accepted", () => {
    expect(rows(one(`${FIT}export const f: Fit = { size: 1, text: "", ...m };`))).toEqual(["width|missing", "height|missing"]);
  });
  it("spread, then written over: it is the literal's, and rejected", () => {
    expect(rows(one(`${FIT}export const f: Fit = { ...m, size: 1, text: "" };`))).toEqual(["width|missing", "height|missing", "size|unknown-prop"]);
  });
  it("a literal inside a spread does not count as written here, but a nested one does", () => {
    const from = "interface T { a: string; in: { b: number } }\n";
    expect(rows(one(`${from}export const t: T = { ...{ a: 1, extra: 1 }, in: { b: 1 } };`))).toEqual(["a|wrong-type"]);
    expect(rows(one(`${from}export const t: T = { ...{ a: 1 }, in: { b: 1, extra: 1 } };`))).toEqual(["a|wrong-type", "in.extra|unknown-prop"]);
  });
  it("against a union, a property of another variant is known unless the tag rules that variant out", () => {
    const untagged = "type U = { a: number; b: number } | { a: number; c: number };\n";
    expect(rows(one(`${untagged}export const u: U = { a: "x", b: 1, c: 1 };`))).toEqual(["a|wrong-type"]);
    const tagged = 'type U = { kind: "b"; b: number } | { kind: "c"; c: number };\n';
    expect(rows(one(`${tagged}export const u: U = { kind: "b", b: 1, c: 1 };`))).toEqual(["c|unknown-prop"]);
  });
  it("known to another variant but the wrong type for it is a wrong type, as TypeScript says", () => {
    const e = one(`type U = { a: number } | { a: number; b: number };\nexport const u: U = { a: 1, b: "no" };`);
    expect(rows(e)).toEqual(["b|wrong-type"]);
    expect(e.result.issues[0]).toMatchObject({ actual: '"no"', expected: "number" });
  });
  it("still names them when nothing else explains the rejection", () => {
    expect(rows(one(`declare const v: { colour: string };\nexport const o: { color?: string } = v;`))).toEqual(["colour|unknown-prop"]);
  });
});

/** Ground truth: TypeScript names one excess property at a time, so take each away and ask again. */
describe("agrees with the compiler", () => {
  let seed = 20261224;
  const random = () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(random() * list.length)]!;
  const some = (list: readonly string[], p: number) => list.filter(() => random() < p);

  const NAMES = ["aa", "bb", "cc", "dd", "ee"];
  const shape = (names: string[], tag = "") => `{ ${[tag, ...names.map((x) => `${x}${random() < 0.3 ? "?" : ""}: number`)].filter(Boolean).join("; ")} }`;
  type Part = { spread: string[] } | { written: string };
  interface Case { target: string; parts: Part[]; tag: string }
  const cases: Case[] = Array.from({ length: 400 }, () => {
    const kind = pick(["plain", "plain", "union", "tagged", "indexed", "pattern", "intersection"]);
    const target =
      kind === "union" ? `${shape(some(NAMES, 0.5))} | ${shape(some(NAMES, 0.5))}`
      : kind === "tagged" ? ["x", "y", "z"].map((t) => shape(some(NAMES, 0.4), `kind: "${t}"`)).join(" | ")
      : kind === "indexed" ? `${shape(some(NAMES, 0.4))} & { [k: string]: number }`
      : kind === "pattern" ? `{ [k: \`a\${string}\`]: number; zz?: number }`
      : kind === "intersection" ? `${shape(some(NAMES, 0.4))} & ${shape(some(NAMES, 0.4))}`
      : shape(some(NAMES, 0.6));
    const parts: Part[] = [];
    for (const x of NAMES) if (random() < 0.75) parts.push(random() < 0.4 ? { spread: [x, ...some(NAMES, 0.15)] } : { written: x });
    return { target, parts: parts.sort(() => random() - 0.5), tag: kind === "tagged" ? pick(["x", "y", "z"]) : "" };
  });
  const text = (c: Case, k: number, gone: Set<string>) => {
    const body = [c.tag && `kind: "${c.tag}"`, ...c.parts.map((p) => ("written" in p ? (gone.has(p.written) ? "" : `${p.written}: 1`) : `...{} as { ${p.spread.map((x) => `${x}: number`).join("; ")} }`))];
    return `export const v${k}: ${c.target} = { ${body.filter(Boolean).join(", ")} };`;
  };

  it("on which properties of 400 mixed literals are excess", () => {
    const file = path.join(dir, "mixed.ts");
    const write = (gone: Set<string>[]) => session.setText(file, cases.map((c, k) => text(c, k, gone[k]!)).join("\n"));
    const rejected = cases.map(() => new Set<string>());
    fs.writeFileSync(file, "");
    write(rejected);
    const found = session.explain(file);

    const options: ts.CompilerOptions = { strict: true, noEmit: true, target: ts.ScriptTarget.ES2022, types: [] };
    for (let round = 0; round < NAMES.length + 1; round++) {
      const source = cases.map((c, k) => text(c, k, rejected[k]!)).join("\n");
      const host = ts.createCompilerHost(options);
      const read = host.getSourceFile.bind(host);
      host.getSourceFile = (f, ...rest) => (f === file ? ts.createSourceFile(f, source, ts.ScriptTarget.ES2022, true) : read(f, ...rest));
      const program = ts.createProgram([file], options, host);
      const sf = program.getSourceFile(file)!;
      const excess = program.getSemanticDiagnostics(sf).filter((d) => d.code === 2353 || d.code === 2561);
      if (!excess.length) break;
      for (const d of excess) rejected[sf.getLineAndCharacterOfPosition(d.start!).line]!.add(source.slice(d.start, d.start! + d.length!));
    }
    expect(rejected.filter((r) => r.size).length).toBeGreaterThan(60);

    const wrong: string[] = [];
    cases.forEach((c, k) => {
      const e = found.find((x) => x.line === k + 1);
      const named = new Set((e?.result.issues ?? []).filter((i) => i.kind === "unknown-prop" || i.kind === "rename").map((i) => i.path));
      const truth = rejected[k]!;
      // A value that names its extras for want of any other reason (weak types) has nothing written that is excess.
      if (!truth.size && named.size && !(e!.result.issues.some((i) => i.kind !== "unknown-prop"))) return;
      if ([...named].sort().join() !== [...truth].sort().join()) wrong.push(`${text(c, k, new Set())}\n   TypeScript: ${[...truth]}  TypeTangle: ${[...named]}  (${e?.result.issues.map((i) => `${i.path} ${i.kind}`)})`);
    });
    expect(wrong).toEqual([]);
  }, 60_000);
});

describe("where a missing property is", () => {
  const e = () => one(`${FIT}export const f: Fit = { text: "", ...m };`);
  it("is said under Missing, on every surface, and leads to the declaration", () => {
    const [width] = e().result.issues;
    expect(width!.alternatives).toEqual([{ path: "size.width", type: "number", basis: "same-name", loc: expect.objectContaining({ start: FIT.indexOf("width", FIT.indexOf("size")) }) }]);
    expect(hoverMarkdown(e())).toMatch(/^\[\*\*width\*\*\]\(command:typetangle\.goto[^)]*\) and \[\*\*height\*\*\]\(command:typetangle\.goto[^)]*\) exist under `size`/);
    expect(panel(e())).toMatch(/<span class="absent">Missing<\/span><span class="note">Exists at <span role="link"[^>]*><code>size<wbr>\.width<\/code>/);
    expect(formatReport(e())).toContain("Exists at size.width: number");
    for (const out of [hoverMarkdown(e()), panel(e()), formatReport(e())]) expect(out).not.toMatch(/moved|rename|did you mean|root cause/i);
  });
  it("earns a single missing property its place in the hover", () => {
    const single = one(`declare const v: { size: { width: number } };\nexport const f: { width: number } = v;`);
    expect(worthShowing(single)).toBe(true);
    expect(worthShowing(one(`declare const v: { size: number };\nexport const f: { width: number } = v;`))).toBe(false);
  });
  it.each([
    ["its type does not fit", "{ size: { width: string } }", "{ width: number }"],
    ["it is in two places", "{ inner: { width: number }; outer: { width: number } }", "{ width: number }"],
    ["the way there may be undefined", "{ size?: { width: number } }", "{ width: number }"],
    ["it may itself be absent", "{ size: { width?: number } }", "{ width: number }"],
    ["it is any", "{ size: { width: any } }", "{ width: number }"],
    ["the target asks for it there as well", "{ customer: { id: number } }", "{ id: number; customer: { id: number } }"],
    ["every object has one", "{ size: { name: string } }", "{ name: string }"],
  ])("is not claimed when %s", (_why, have, want) => {
    const [i] = one(`declare const v: ${have};\nexport const f: ${want} = v;`).result.issues;
    expect(i).toMatchObject({ kind: "missing" });
    expect(i!.alternatives).toBeUndefined();
  });
  it("is not claimed for what a callback is handed", () => {
    const [i] = one(`declare const cb: (e: { width: number }) => void;\nexport const f: (e: { size: { width: number } }) => void = cb;`).result.issues;
    expect(i).toMatchObject({ kind: "missing", input: true });
    expect(i!.alternatives).toBeUndefined();
  });
  it("gives the whole path when the object is nested", () => {
    const [i] = one(`declare const v: { box: { size: { width: number } } };\nexport const f: { box: { width: number } } = v;`).result.issues;
    expect(i!.alternatives![0]!.path).toBe("box.size.width");
  });
});

describe("how much of a union fails", () => {
  const status = (have: string, want: string) => one(`declare const v: ${have};\nexport const f: ${want} = v;`);
  it("names the one member that fails", () => {
    const e = status('"open" | "paid" | "refunded"', '"open" | "paid"');
    expect(headline(e)).toBe('"refunded" is incompatible');
    expect(hoverMarkdown(e)).toBeUndefined(); // TypeScript's second line says exactly this
    expect(panel(e)).toMatch(/<span class="bad"[^>]*><span class="t-str">&quot;refunded&quot;<\/span>/); // marked where it stands
  });
  it("counts when some fail; when all do, the type is what is wrong", () => {
    expect(headline(status('"a" | "b" | "c"', '"a"'))).toBe("2 of 3 members incompatible");
    expect(headline(status('"a" | "b" | "c"', "number"))).toBe("1 mismatch");
  });
});

/** TypeScript names an unknown attribute only when everything else on the element fits. So: ask it about the attribute alone. */
describe("props a component does not take", () => {
  const HEAD = `import type { ReactNode } from "react";
declare module "react" { interface Attributes { css?: string } }
interface P { size: number; loading?: boolean; children?: ReactNode }
declare function Plain(p: P): null;
declare function Either(p: { size: number; href: string } | { size: number; onPress?: () => void }): null;
declare function Open(p: { size: number; [k: string]: unknown }): null;
declare function Loose(p: any): null;
declare function Empty(p: {}): null;
declare function Generic<T extends { size: unknown }>(p: T): null;
declare const more: { other: 1 };
`;
  const check = (jsx: string) => {
    const file = path.join(process.cwd(), "test/fixtures", `virtual-${n++}.tsx`); // next to real files, so that React's types resolve
    const scratch = new Session();
    scratch.setText(file, `${HEAD}export const x = ${jsx};\n`);
    return scratch.explain(file).flatMap((e) => e.result.issues.map((i) => `${i.path}|${i.kind}${i.hint ? `|${i.hint.name}` : ""}`));
  };
  const options: ts.CompilerOptions = { strict: true, jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, skipLibCheck: true, noEmit: true };
  const cases = [
    `<Plain size={1} isLoading />`, `<Plain size={1} data-id="1" />`, `<Plain size={1} key="a" />`, `<Plain size={1} css="a" />`, `<Plain size={1} title="a" />`,
    `<Either size={1} onPress={() => {}} />`, `<Either size={1} title="a" />`, `<Open size={1} title="a" />`, `<Loose size={1} title="a" />`, `<Empty title="a" />`,
    `<Generic size={1} title="a" />`, `<div titel="a" />`, `<div title="a" />`, `<Plain size={1} loading>text</Plain>`,
    `<Plain size={1} title="a" {...more} />`, `<Plain {...more} size={1} title="a" />`, `<Plain size={1} {...more} />`, `<Plain {...(more as any)} size={1} title="a" />`,
  ];
  const file = path.join(process.cwd(), "test/fixtures/virtual-oracle.tsx");
  const host = ts.createCompilerHost(options);
  const [read, exists] = [host.getSourceFile.bind(host), host.fileExists.bind(host)];
  const text = HEAD + cases.map((c, k) => `export const v${k} = ${c};`).join("\n");
  host.getSourceFile = (f, ...rest) => (f === file ? ts.createSourceFile(f, text, ts.ScriptTarget.ES2022, true) : read(f, ...rest));
  host.fileExists = (f) => f === file || exists(f);
  const program = ts.createProgram([file], options, host);
  const sf = program.getSourceFile(file)!;
  const first = HEAD.split("\n").length - 1;
  const rejected = new Set(program.getSemanticDiagnostics(sf).map((d) => sf.getLineAndCharacterOfPosition(d.start!).line - first));

  it("has both kinds of cases, by TypeScript's verdict", () => {
    expect([...rejected].sort((a, b) => a - b)).toEqual([0, 4, 6, 9, 11, 14, 15]);
  });
  it.each(cases.map((c, k) => [c, k] as const))("%s", (jsx, k) => {
    // The same attribute next to a wrong one, where TypeScript does not mention it.
    const hidden = check(jsx.replace(/size=\{1\}/, "size={undefined}")).filter((r) => r.includes("unknown-prop"));
    expect(hidden.length > 0).toBe(rejected.has(k));
  });
  it("suggests the new name, also next to a spread, but not when a later spread brings the attribute itself", () => {
    expect(check(`<Plain size="1" isLoading />`)).toEqual(expect.arrayContaining(["size|wrong-type", "isLoading|unknown-prop|loading"]));
    expect(check(`<Plain size="1" isLoading {...more} />`)).toEqual(["size|wrong-type", "isLoading|unknown-prop|loading"]);
    expect(check(`<Plain size="1" other={2} {...more} />`)).toEqual(["size|wrong-type"]);
  });
});

it("does not call the argument of a function with a tuple of arguments by an invented name", () => {
  const [e] = explain("declare function dispatch(...args: [action: { id: number; on: boolean }]): void;\ndispatch({ id: 'a', on: 1 });");
  expect(plainTitle(summarize(e!))).toBe("Argument 1 of dispatch · 2 mismatches");
  const [rest] = explain("declare function add(...items: { id: number; on: boolean }[]): void;\nadd({ id: 'a', on: 1 });");
  expect(plainTitle(summarize(rest!))).toBe("Argument items[0] of add · 2 mismatches");
});

it("links a missing nested property to the object it is missing from", () => {
  const source = "interface Have {\n  a: {\n    b: { x: 1 };\n  };\n}\ndeclare const have: Have;\nexport const want: { a: { b: { x: 1; y: 2; z: 3 } } } = have;";
  const [e] = explain(source);
  const html = panelHtml([{ explained: e!, codeLine: "", active: false, index: 0, lineAt: (loc) => source.slice(0, loc.start).split("\n").length }], "x.ts");
  expect(html).toContain(">L3<");
  expect(html).not.toContain(">L2<");
});

it("never suggests an array method for a missing property", () => {
  const [e] = explain("type LngLat = [lng: number, lat: number];\ndeclare const at: { from: LngLat; to: LngLat };\nexport const b: { from: { lat: number; lng: number }; to: string } = at;");
  expect(JSON.stringify(e!.result.issues)).not.toMatch(/"flat"|"at"\}/);
  expect(e!.result.issues.every((i) => !i.lookalikes)).toBe(true);
  const [read] = explain("type LngLat = [lng: number, lat: number];\nexport const f = (p: LngLat) => p.lat;");
  expect(read!.result.issues[0]!.alternatives!.map((a) => a.path)).toEqual(["[1]"]);
});
