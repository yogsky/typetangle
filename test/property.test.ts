import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { formatReport, type Explained } from "../src/explain.ts";
import { headline, hoverMarkdown, panelHtml, worthShowing } from "../src/render.ts";
import { Session } from "../src/session.ts";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "tt-prop-"));
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));
let n = 0;
function explain(source: string) {
  const file = path.join(dir, `p${n++}.ts`);
  fs.writeFileSync(file, source);
  return { list: new Session().explain(file), source };
}
const one = (source: string) => {
  const { list } = explain(source);
  expect(list).toHaveLength(1);
  return list[0]!;
};
const alts = (e: Explained, name: string) => (e.result.issues.find((i) => i.path === name)!.alternatives ?? []).map((a) => `${a.basis} ${a.path}`);
/** The panel without its stylesheet, whose class names would match almost anything. */
const panel = (e: Explained) => panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], "x.ts").replace(/<style>[\s\S]*<\/style>/, "");

const DRAG = `
interface State { change: { accumulated: number; instant: number }; originalValue: number }
export const onDrag: (s: State) => void = ({ accumulatedChange, instantChange, originalValue }) => {};
`;

describe("property does not exist", () => {
  it("destructuring: one card for the type, naming its declaration and what it has", () => {
    const e = one(DRAG);
    expect(e.result.issues.map((i) => `${i.path}|${i.kind}`)).toEqual(["accumulatedChange|no-property", "instantChange|no-property"]);
    expect(e.object).toMatchObject({ label: "State", declared: { line: 2 } });
    expect(e.object!.props.map((p) => p.name)).toEqual(["change", "originalValue"]);
    expect(e.object!.props.every((p) => p.loc)).toBe(true);
    expect(headline(e)).toBe("2 properties don't exist");
    expect(worthShowing(e)).toBe(true);
  });

  it("labels a name-based guess as a guess, never as a rename", () => {
    const e = one(DRAG);
    expect(alts(e, "accumulatedChange")).toEqual(["similar-name change.accumulated"]);
    expect(hoverMarkdown(e)).toMatch(/^Did you mean \[`change\.accumulated`\]\(command:typetangle\.goto[^)]*\)\? /);
    for (const out of [formatReport(e), panel(e)]) {
      expect(out).toMatch(/Did you mean/);
      expect(out).not.toMatch(/exists at|rename|moved to|replaced by/i);
    }
  });

  it("property access: states where a property of that name really is, and keeps every use", () => {
    const e = one(`declare const view: { current: { x: number; y: number }; previous: null | { x: number } };
export const a = view.x + view.y;
export const b = view.x;`);
    expect(e.rootLabel).toBe("view");
    expect(e.ranges).toHaveLength(3);
    expect(alts(e, "x")).toEqual(["same-name current.x", "same-name previous?.x"]);
    expect(alts(e, "y")).toEqual(["same-name current.y"]);
    expect(e.result.issues[0]!.uses!.map((u) => u.line)).toEqual([2, 3]);
    expect(e.sites!.map((s) => s.line)).toEqual([2, 3]);
    expect(formatReport(e)).toContain("Exists at current.x (number)");
    expect(formatReport(e)).toContain("used on lines 2, 3");
  });

  it("names the alias an inline parameter type is written in", () => {
    const e = one(`type Handler = (p: { alpha: number; beta: { gamma: string } }) => void;
export const h: Handler = ({ gamma }) => {};`);
    expect(e.object!.declared).toMatchObject({ name: "Handler", line: 1 });
    expect(alts(e, "gamma")).toEqual(["same-name beta.gamma"]);
  });

  it("union: says which members have the property", () => {
    const e = one(`type R = { ok: true; value: string } | { ok: false; error: string };
export const read = (r: R) => r.value;`);
    expect(e.result.issues[0]!.onMembers).toEqual({ has: ["{ ok: true; value: string; }"], lacks: ["{ ok: false; error: string; }"], when: [{ at: "", prop: "ok", values: ["true"] }] });
    expect(worthShowing(e)).toBe(true);
    expect(formatReport(e)).toContain("exists on: { ok: true; value: string; }");
  });

  it("tuple: points at the element carrying that label", () => {
    const e = one(`declare const p: [x: number, y: number];
export const a = p.x;`);
    expect(alts(e, "x")).toEqual(["same-name [0]"]);
    expect(e.object!.props.map((p) => p.name)).toEqual(["[0] x", "[1] y"]);
  });

  it("repeats TypeScript's own spelling suggestion as TypeScript's, and stays quiet when that is all there is", () => {
    const e = one(`declare const u: { userName: string };
export const a = u.usrName;`);
    expect(alts(e, "usrName")).toEqual(["typescript userName"]);
    expect(formatReport(e)).toContain("Did you mean userName? (string)");
    expect(worthShowing(e)).toBe(false);
    expect(worthShowing(e, 1)).toBe(true);
  });

  it("stays quiet on a short, complete TypeScript message with nothing to add", () => {
    const e = one(`declare const u: { a: number };
export const x = u.zzz;`);
    expect(worthShowing(e)).toBe(false);
  });

  it("explains nothing for a primitive or never, where listing members would be noise", () => {
    expect(explain(`declare const s: string;\nexport const a = s.foo;`).list).toEqual([]);
    expect(explain(`declare const s: never;\nexport const a = (s as never).foo;`).list).toEqual([]);
  });

  it("stays quiet about the global object", () => {
    expect(explain(`export const a = window.zzqqAnalytics;\nexport const b = window.zzqqTracker;`).list).toEqual([]);
  });

  it("lists and suggests only your own members on a type that also has the DOM's", () => {
    const e = one(`declare const el: HTMLElement & { extra: { value: string } };\nexport const j = el.value;`);
    expect(e.object!.props.map((p) => p.name)).toEqual(["extra"]);
    expect(e.object!.builtIn).toBeGreaterThan(50);
    expect(alts(e, "value")).toEqual(["same-name extra.value"]);
    expect(formatReport(e).length).toBeLessThan(600);
  });

  it("names modules and `this` readably", () => {
    fs.writeFileSync(path.join(dir, "mod.ts"), "export const alpha = 1;\n");
    expect(one(`import * as ns from "./mod";\nexport const c = ns.alpa;`).object!.label).toBe("module mod.ts");
    expect(one(`export class Store { items = 1; load() { return this.itms; } }`).object!.label).toBe("Store");
  });

  it("never lists private members as available", () => {
    const e = one(`class Box { private secret = 1; size = 2 }\nexport const a = new Box().secre;`);
    expect(e.object!.props.map((p) => p.name)).toEqual(["size"]);
    expect(alts(e, "secre")).not.toContain("similar-name secret");
  });

  it("does not offer a short word just because it occurs inside the name", () => {
    const e = one(`declare const u: { type: string; custom: number };\nexport const x = u.customType;`);
    expect(alts(e, "customType")).toEqual(["similar-name custom"]);
  });

  it("does not offer members every object has", () => {
    const e = one(`declare const u: { a: { b: number }; s: string };\nexport const x = u.length;`);
    expect(alts(e, "length")).toEqual([]);
  });

  it("the hover is about the property under the cursor only", () => {
    const { list, source } = explain(`declare const view: { current: { x: number; y: number } };
export const a = view.x;
export const b = view.y;`);
    const md = hoverMarkdown(list[0]!, source.indexOf("view.y") + "view.".length);
    expect(md).toContain("Exists at [`current.y`]");
    expect(md).not.toMatch(/current\.x|\bx\b|number|exist on/);
  });

  it("escapes names and types in the panel", () => {
    const e = one(`declare const u: { "<img>": { deep: string }; t: "<b>" };\nexport const x = u.deep;`);
    expect(panel(e)).not.toContain("<img>");
    expect(panel(e)).not.toContain("<b>\"");
  });
});

describe("the same mismatch on several lines", () => {
  const HEAD = `declare function track(e: { id: number; k: string }): void;
declare const draft: { id: string; k: string };
`;
  it("is one card that lists each line", () => {
    const e = one(`${HEAD}track(draft);\ntrack(draft);\ntrack(draft);`);
    expect(e.sites!.map((s) => s.line)).toEqual([3, 4, 5]);
    expect(e.ranges).toHaveLength(3);
    expect(formatReport(e)).toContain("same mismatch on lines 3, 4, 5");
    for (const r of e.ranges) expect(hoverMarkdown(e, r.start)).not.toMatch(/lines|same mismatch/i); // that it happens elsewhere is for the panel
    expect(panel(e).match(/class="goto site"/g)).toHaveLength(3);
  });

  it("is not merged when the values are declared separately, even with the same shape", () => {
    const { list } = explain(`${HEAD}declare const other: { id: string; k: string };\ntrack(draft);\ntrack(other);`);
    expect(list).toHaveLength(2);
    for (const e of list) expect(e.sites).toBeUndefined();
  });

  it("is not merged when each line writes its own object", () => {
    const { list } = explain(`${HEAD}track({ id: "1", k: "a" });\ntrack({ id: "1", k: "a" });`);
    expect(list).toHaveLength(2);
  });
});

describe("return values", () => {
  it("explains a returned value against the declared return type", () => {
    const e = one(`export function bounds(): { x1: number; y1: number } {\n  const c = [1, 2];\n  return c;\n}`);
    expect(e.result.issues.map((i) => `${i.path}|${i.kind}`)).toEqual(["x1|missing", "y1|missing"]);
    expect(e.rootLabel).toBe("return value");
  });

  it("compares the awaited types in an async function", () => {
    const e = one(`declare const u: { id: string };\nexport async function load(): Promise<{ id: number; name: string }> {\n  return u;\n}`);
    expect(e.result.issues.map((i) => `${i.path}|${i.kind}`)).toEqual(["id|wrong-type", "name|missing"]);
  });
});

describe("possible rename", () => {
  it("is only claimed when the value would fit under the new name", () => {
    const e = one(`declare const s: { customType: string; n: number };\nexport const t: { custom: { name: string }; n: number } = s;`);
    expect(e.result.issues.map((i) => i.kind)).toEqual(["missing"]);
    expect(e.result.issues[0]!.lookalikes!.map((x) => x.name)).toEqual(["customType"]);
    expect(formatReport(e)).toContain("Similar property: customType · incompatible type");
  });

  it("keeps saying which union member was compared, alongside the look-alike", () => {
    const e = one(`declare const s: { type: "custom"; customType: string };
export const t: { type: "custom"; custom: { name: string } } | { type: "other" } = s;`);
    expect(e.result.issues[0]!.when).toEqual([{ at: "", prop: "type", values: ['"custom"'] }]);
    const text = [formatReport(e), hoverMarkdown(e)!, panel(e)].map((out) => out.replace(/\]\([^)]*\)/g, "").replace(/<[^>]*>|[`[]/g, "").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"'));
    for (const out of text) expect(out).toMatch(/When type === "custom"[\s\S]*Similar property: customType · incompatible type/);
  });

  it("names every look-alike once, on the missing row", () => {
    const e = one(`export const t: { change: { a: number }; n: number } = { accumulatedChange: 1, instantChange: 2, n: 1 };`);
    const missing = e.result.issues.find((i) => i.kind === "missing")!;
    expect(missing.lookalikes!.map((x) => x.name)).toEqual(["accumulatedChange", "instantChange"]);
    expect(e.result.issues.filter((i) => i.kind === "unknown-prop").map((i) => i.hint)).toEqual([undefined, undefined]);
  });

  it("is not claimed for a mistyped literal property either", () => {
    const e = one(`export const t: { custom: { name: string }; n: number } = { customType: "a", n: 1 };`);
    expect(e.result.issues.map((i) => i.kind).sort()).toEqual(["missing", "unknown-prop"]);
  });
});
