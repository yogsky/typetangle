import { describe, it, expect } from "vitest";
import { runCases, keys } from "./helpers.ts";
import { displayPath } from "../src/render.ts";
import { virtualProgram, explainAll } from "../src/explain.ts";

const item = `type Item = { sku: string; price: number; tags: string[] };`;
const issues = (cases: Record<string, string>) =>
  Object.fromEntries(Object.entries(runCases(cases)).map(([k, es]) => [k, es.flatMap((e) => e.result.issues.map((i) => `${i.path}|${i.kind}`)).sort()]));

describe("array literals report which element is wrong", () => {
  const r = issues({
    inProperty: `${item}
type Cart = { items: Item[] };
const cart: Cart = { items: [{ sku: "a", price: 1, tags: [] }, { sku: "b", price: "2", tags: [] }, { sku: "c", price: 3 }] };`,
    viaDeclaredConst: `${item}
const raw = { items: [{ sku: "a", price: 1, tags: [] }, { sku: "b", price: "2", tags: [] }, { sku: "c", price: 3 }] };
const cart: { items: Item[] } = raw;`,
    rootArray: `type I = { sku: string; price: number };
const items: I[] = [{ sku: "a", price: 1 }, { sku: "b", price: "2" }, { sku: 3, price: 3 }];`,
    callArgument: `type I = { sku: string; price: number };
declare function add(items: I[]): void;
add([{ sku: "a", price: 1 }, { sku: "b", price: "2" }, { sku: 3, price: 3 }]);`,
    nested: `type T = { rows: { cells: { v: number }[] }[] };
const raw = { rows: [{ cells: [{ v: 1 }, { v: "x" }] }, { cells: [{ v: 2 }] }, { cells: [{ v: 3 }, { v: 4 }, { v: "y" }] }] };
const t: T = raw;`,
    arrayOfArrays: `const raw = { grid: [[1, 2], [3, "4"]] };
const t: { grid: number[][] } = raw;`,
    primitives: `const raw = { ids: [1, 2, "3"] };
const t: { ids: number[] } = raw;`,
    shorthand: `type I = { sku: string };
const items = [{ sku: "a" }, { sku: 2 }];
const t: { items: I[] } = { items };`,
    asConst: `type I = { sku: string };
const raw = { items: [{ sku: "a" }, { sku: 2 }] } as const;
const t: { items: I[] } = raw;`,
  });
  it("a property holding the literal, written inline or reached through a const", () => {
    expect(r.inProperty).toEqual(["items[1].price|wrong-type", "items[2].tags|missing"]);
    expect(r.viaDeclaredConst).toEqual(["items[1].price|wrong-type", "items[2].tags|missing"]);
  });
  it("a missing property in one element is 'missing', not 'undefined' blurred across all elements", () => {
    expect(r.viaDeclaredConst).not.toContain("items[].tags|wrong-type");
  });
  it("an array that is the value itself, or a call argument", () => {
    expect(r.rootArray).toEqual(["[1].price|wrong-type", "[2].sku|wrong-type"]);
    expect(r.callArgument).toEqual(["[1].price|wrong-type", "[2].sku|wrong-type"]);
  });
  it("nested arrays carry every index and report every bad element, not just the first", () => {
    expect(r.nested).toEqual(["rows[0].cells[1].v|wrong-type", "rows[2].cells[2].v|wrong-type"]);
    expect(r.arrayOfArrays).toEqual(["grid[1][1]|wrong-type"]);
  });
  it("primitive elements, shorthand properties and as-const", () => {
    expect(r.primitives).toEqual(["ids[2]|wrong-type"]);
    expect(r.shorthand).toEqual(["items[1].sku|wrong-type"]);
    expect(r.asConst).toEqual(["items[1].sku|wrong-type"]);
  });
});

describe("array literals: when indexes would be wrong, none are shown", () => {
  const r = issues({
    spread: `type I = { sku: string };
const a = [{ sku: "a" }];
const raw = { items: [...a, { sku: 2 }] };
const t: { items: I[] } = raw;`,
    notALiteral: `type I = { sku: string };
declare const src: { sku: number }[];
const t: I[] = src;`,
    fromCall: `type I = { sku: string };
declare function load(): { sku: number }[];
const t: { items: I[] } = { items: load() };`,
    mutableLet: `type I = { sku: string };
let xs = [{ sku: 1 }];
const t: I[] = xs;`,
    empty: `type I = { sku: string };
const t: { items: I[]; n: number } = { items: [], n: "x" };`,
    tuple: `const raw = { pair: [1, "b"] as [number, string] };
const t: { pair: [number, number] } = raw;`,
  });
  it("spreads shift positions, so the generic path is kept", () => {
    expect(r.spread).toEqual(["items[].sku|wrong-type"]);
  });
  it("values that were not written as a literal keep the generic path", () => {
    expect(r.notALiteral).toEqual(["[].sku|wrong-type"]);
    expect(r.fromCall).toEqual(["items[].sku|wrong-type"]);
    expect(r.mutableLet).toEqual(["[].sku|wrong-type"]);
  });
  it("an empty literal is fine and does not hide other problems", () => {
    expect(r.empty).toEqual(["n|wrong-type"]);
  });
  it("tuples keep their own element labels", () => {
    expect(r.tuple).toEqual(["pair[1]|wrong-type"]);
  });
});

describe("the same problem in many elements is one finding", () => {
  const rows = (n: number, bad: (i: number) => boolean) =>
    `type R = { id: number; name: string };
const raw = { rows: [${Array.from({ length: n }, (_, i) => (bad(i) ? `{ name: "r${i}" }` : `{ id: ${i}, name: "r${i}" }`)).join(", ")}] };
const t: { rows: R[] } = raw;`;
  const r = runCases({
    three: rows(5, (i) => i < 3),
    four: rows(6, (i) => i < 4),
    all: rows(200, () => true),
    mixed: `type R = { id: number; name: string };
const raw = { rows: [{ name: "a" }, { name: "b" }, { name: "c" }, { name: "d" }, { id: 1, name: 2 }] };
const t: { rows: R[] } = raw;`,
  });
  const of = (k: string) => r[k]!.flatMap((e) => e.result.issues);
  it("up to three are listed individually", () => {
    expect(of("three").map((i) => i.path).sort()).toEqual(["rows[0].id", "rows[1].id", "rows[2].id"]);
  });
  it("more than three collapse into one, saying how many", () => {
    const i = of("four");
    expect(i).toHaveLength(1);
    expect(i[0]!.path).toBe("rows[].id");
    expect(i[0]!.elements).toEqual({ count: 4, of: 6 });
  });
  it("a list where every row is wrong stays one row, and stays fast", () => {
    const t0 = Date.now();
    const i = of("all");
    expect(i).toHaveLength(1);
    expect(i[0]!.elements).toEqual({ count: 200, of: 200 });
    expect(Date.now() - t0).toBeLessThan(50); // result is already computed; guards against re-running per element
  });
  it("different problems are not merged with each other", () => {
    expect(of("mixed").map((i) => `${i.path}|${i.elements?.count ?? ""}`).sort()).toEqual(["rows[4].name|", "rows[].id|4"]);
  });
});

describe("unions of elements", () => {
  it("each element is matched to its own union member", () => {
    const r = runCases({
      actions: `type A = { type: "add"; id: number } | { type: "remove"; ids: number[] };
const t: { queue: A[] } = { queue: [{ type: "add", id: "1" }, { type: "remove", ids: [1, 2] }, { type: "remove", ids: ["3"] }] };`,
    });
    expect(r.actions!.flatMap((e) => keys(e))).toEqual(["queue[0].id|wrong-type", "queue[2].ids[0]|wrong-type"].sort());
  });
});

describe("JSX attributes", () => {
  it("number the elements of an array attribute", () => {
    const { program } = virtualProgram({
      "list.tsx": `
        interface P { rows: { id: number; label: string }[] }
        declare function List(p: P): null;
        export const x = <List rows={[{ id: 1, label: "a" }, { id: "2", label: "b" }, { id: 3 }]} />;`,
    });
    const flat = explainAll(program).flatMap((e) => keys(e));
    expect(flat).toEqual(["rows[1].id|wrong-type", "rows[2].label|missing"].sort());
  });
});

describe("display", () => {
  it("indexes survive path formatting", () => {
    expect(displayPath({ path: "rows[0].cells[1].v", kind: "wrong-type", expected: "number" })).toBe("rows[0].cells[1].v");
  });
});

describe("rendering", () => {
  const r = runCases({
    cart: `type Item = { sku: string; price: number; tags: string[] };
const cart: { items: Item[] } = { items: [{ sku: "a", price: 1, tags: [] }, { sku: "b", price: "2", tags: [] }, { sku: "c", price: 3 }] };`,
    cartValue: `type Item = { sku: string; price: number; tags: string[] };
const raw = { items: [{ sku: "a", price: 1, tags: [""] }, { sku: "b", price: "2", tags: [""] }, { sku: "c", price: 3 }] };
const cart: { items: Item[] } = raw;`,
    many: `type R = { id: number };
const raw = { rows: [{}, {}, {}, {}, {}] };
const t: { rows: R[] } = raw;`,
  });
  it("hover and panel show the element index in the path", async () => {
    const { hoverMarkdown, panelHtml } = await import("../src/render.ts");
    // TypeScript puts each of these two on its own element: the first is a plain sentence.
    expect(hoverMarkdown(r.cart![0]!)).toMatch(/^1 other issue in `cart`/);
    const e = r.cartValue![0]!;
    const text = (h: string) => h.replace(/<[^>]+>/g, "").replace(/&#(\d+);/g, (_, c) => String.fromCharCode(+c));
    expect(text(hoverMarkdown(e)!)).toMatch(/^\[items\].*· 2 mismatches/);
    for (const k of [1, 2]) expect(text(hoverMarkdown(e)!)).toContain(`| [${k}].[**`);
    expect(text(panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], "x"))).toContain("items[1].price");
  });
  it("a collapsed finding says how many elements it covers, in the hover, panel and report", async () => {
    const { hoverMarkdown, panelHtml } = await import("../src/render.ts");
    const { formatReport } = await import("../src/explain.ts");
    const e = r.many![0]!;
    expect(hoverMarkdown(e)).toContain("In 5 of 5 elements");
    expect(panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], "x")).toContain("In 5 of 5 elements");
    expect(formatReport(e)).toContain("In 5 of 5 elements");
  });
});
