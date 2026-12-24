/**
 * What a person reads, not what the engine compared: "actual" is what their code has or accepts, "expected" is what is
 * required of it. Parameters are compared the other way round, and the two must never be swapped on the page.
 */
import { describe, it, expect } from "vitest";
import { hoverMarkdown, panelHtml, plainParts, plainTitle, sides, summarize, displayPath, combined, ordered } from "../src/render.ts";
import { formatReport, type Explained } from "../src/explain.ts";
import { whenText } from "../src/when.ts";
import { runCases } from "./helpers.ts";

const r = runCases({
  // the interface asks for string, the implementation takes number
  member: `type E = { memberId: string };
    type P = { onChange: (event: E) => void };
    const p: P = { onChange: (event: { memberId: number; changes: boolean }) => {} };`,
  scalar: `declare const log: (name: number) => void; const g: (label: string) => void = log;`,
  twice: `declare const f: (cb: (v: { a: number }) => void) => void;
    const g: (cb: (v: { a: string }) => void) => void = f;`,
  returned: `declare const f: () => { a: string }; const g: () => { a: number } = f;`,
  optional: `declare const s: (e: { id: string }) => void; const g: (e: { id: string | undefined }) => void = s;`,
  renamed: `declare const read: (o: { userName: string }) => void; const g: (o: { username: string }) => void = read;`,
  union: `declare const f: (v: number) => void; const g: (v: "a" | "b" | "c") => void = f;`,
  generic: `declare const f: (topic: number) => void; const g: <T extends string>(topic: T) => void = f;`,
  plain: `declare const s: { id: string; extra: number }; const t: { id: number; name: string } = s;`,
  argument: `type Name = "a" | "b"; declare function shortcut(options: { name: Name }): void;
    declare const action: { name: Name }; shortcut(action.name);`,
  unnamed: `declare function pair(...[first, second]: [number, { a: 1 }]): void; declare const s: string; pair(1, s);`,
  returnStatement: `function load(): { id: number } { const found = { id: "x" }; return found; }`,
  variants: `type Reply = { status: "ok"; id: string } | { status: "cached"; id: string } | { status: "legacy"; id: boolean };
    declare const reply: Reply; const saved: { status: string; id: number } = reply;`,
});

const one = (k: keyof typeof r) => r[k]![0]!;
const read = (e: Explained) =>
  Object.fromEntries(
    ordered(e.result.issues).map((i) => {
      const s = sides(i);
      return [displayPath(i), [plainParts(s.actual), plainParts(s.expected)]];
    }),
  );
const page = (e: Explained) => panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], "x").replace(/<style>[\s\S]*<\/style>/, "");
const words = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/\s+/g, " ");

describe("which side is which", () => {
  it("says what a callback accepts, and what it must accept, for a property of its parameter", () => {
    expect(read(one("member"))["onChange(event).memberId"]).toEqual(["accepts number", "must accept string"]);
  });
  it("says a property the callback requires is not passed in, not that it is missing from their code", () => {
    expect(read(one("member"))["onChange(event).changes"]).toEqual(["requires boolean", "not passed in"]);
  });
  it("does the same for a callback that is the value itself", () => {
    expect(read(one("scalar"))).toEqual({ "g(label)": ["accepts number", "must accept string"] });
  });
  it("turns back the right way round inside a parameter of a parameter", () => {
    expect(read(one("twice"))).toEqual({ "g(cb)(v).a": ["number", "string"] });
  });
  it("leaves a return value as it is", () => {
    expect(read(one("returned"))).toEqual({ "g().a": ["string", "number"] });
  });
  it("does not call a parameter that rejects undefined 'may be undefined'", () => {
    expect(read(one("optional"))).toEqual({ "g(e).id": ["accepts only string", "must also accept undefined"] });
  });
  it("points a rename at the code that reads the name", () => {
    expect(read(one("renamed"))).toEqual({ "g(o).userName": ["reads userName", "is passed username"] });
  });
  it("puts a union the caller may pass on the expected side", () => {
    expect(read(one("union"))).toEqual({ "g(v)": ["accepts number", 'must accept "a" | "b" | "c"'] });
  });
  it("shows a generic caller's type parameter, with its constraint", () => {
    expect(read(one("generic"))).toEqual({ "g(topic)": ["accepts number", "must accept T"] });
    expect(one("generic").result.issues[0]!.note).toBe("T extends string");
  });
  it("keeps plain values actual then expected", () => {
    expect(read(one("plain"))).toEqual({ id: ["string", "number"], name: ["missing", "string"] });
  });
  it("is the same in the hover, the panel and the copied report", () => {
    const e = one("member");
    for (const out of [words(page(e)), hoverMarkdown(e)!.replace(/`|\[|\]\([^)]*\)/g, ""), formatReport(e)]) {
      expect(out).toMatch(/accepts\s+number/i);
      expect(out).toMatch(/must accept\s+string/i);
      expect(out).not.toMatch(/accepts\s+string|must accept\s+number|received/i);
    }
    expect(words(page(e)).indexOf("Actual")).toBeLessThan(words(page(e)).indexOf("Expected"));
    expect(formatReport(e)).toContain("actual: accepts number, expected: must accept string");
  });
});

describe("a single problem keeps its way into the code", () => {
  it("links the required type of a missing property to where it is declared", () => {
    const e = runCases({ one: `type T = { custom: { name: string } }; declare const s: { n: 1 }; const t: T = s;` }).one![0]!;
    const i = e.result.issues[0]!;
    expect(page(e)).toContain(`data-start="${i.target!.start}"`);
  });
});

describe("a property missing from an object written inside another type", () => {
  it("is not said to be missing from that type itself", () => {
    const e = runCases({ one: `type Callback = (input: { change: number; first: string }) => void; const run: Callback = ({ chnge }) => {};` }).one![0]!;
    expect(plainTitle(summarize(e))).toBe("chnge doesn't exist on an object in Callback");
    expect(hoverMarkdown(e)).toMatch(/^Did you mean \[`change`\]/);
  });
});

describe("a variable that is itself the mismatch", () => {
  it("is not named again under its own heading", () => {
    const e = runCases({ one: `declare const size: "small" | { px: number }; const width: { px: number } = size;` }).one![0]!;
    expect(plainTitle(summarize(e))).toBe("width has the wrong type");
    expect(page(e)).not.toContain('class="context"');
  });
});

describe("a value with no property path is called what the code calls it", () => {
  const nowhere = (e: Explained) => [words(page(e)), hoverMarkdown(e), formatReport(e)].join("\n");
  it("uses the parameter name of the called function and shows the call", () => {
    const e = one("argument");
    expect(plainTitle(summarize(e))).toBe("Wrong argument options of shortcut");
    expect(displayPath(combined(e.result.issues)[0]!)).toBe("options");
    expect(words(page(e))).toContain("shortcut(action.name)");
    expect(nowhere(e)).not.toContain("the value");
  });
  it("numbers an argument whose parameter has no name, and never invents one", () => {
    const e = one("unnamed");
    expect(e.subject).toMatchObject({ kind: "argument", name: "argument 2" });
    expect(plainTitle(summarize(e))).toBe("Wrong argument 2 of pair");
  });
  it("names the function whose return value is wrong", () => {
    const e = one("returnStatement");
    expect(e.subject).toMatchObject({ kind: "return", title: [{ code: "load", at: { start: expect.any(Number) } }, " return value"] });
  });
});

describe("union variants", () => {
  it("are told apart by the property that identifies them, with the whole shape still to hand", () => {
    const e = one("variants");
    const [grouped, single] = ordered(e.result.issues);
    expect(whenText(grouped!.when!)).toBe('status === "ok" || status === "cached"');
    expect(grouped!.within!.members[0]!.label).toContain("id: string");
    expect(whenText(single!.when!)).toBe('status === "legacy"');
  });
  it("are not abbreviated when no property tells them all apart", () => {
    const e = runCases({ same: `declare const s: { k: "a"; id: string } | { k: "a"; id: string; more: 1 }; const t: { id: number } = s;` }).same![0]!;
    for (const i of e.result.issues) expect(i.when).toBeUndefined();
  });
});
