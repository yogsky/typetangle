import { describe, expect, it } from "vitest";
import { formatReport } from "../src/explain.ts";
import { headline, hoverMarkdown, inlineText, panelHtml, worthShowing } from "../src/render.ts";
import type { Explained } from "../src/explain.ts";
import { whenText } from "../src/when.ts";
import { runCases, keys } from "./helpers.ts";

const panel = (e: Explained) => panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], "x.ts");
const many = Array.from({ length: 90 }, (_, i) => `"k${i}"`);

const r = runCases({
  literals: `
    type Name = "copy" | "paste" | "cut" | "zoomIn";
    declare function get(p: { name: Name; idx?: number }): string;
    declare const n: Name;
    get(n);`,
  huge: `
    type Key = ${many.join(" | ")};
    declare const k: Key;
    const v: { key: Key } = k;`,
  nested: `
    type Reply = { status: "ok"; id: string } | { status: "cached"; id: string } | { status: "legacy"; id: boolean };
    declare const reply: Reply;
    const saved: { status: string; id: number } = reply;`,
  partial: `
    declare const size: "small" | "large" | number | { px: number };
    const width: { px: number } = size;`,
  distinct: `
    declare const m: "p" | "q" | { name: boolean } | { other: 1 };
    const y: { name: string } = m;`,
  sameAbbreviation: `
    type Src = { kind: "a"; v: { aaaaaaaaaaaaaaaaaaaaaaaa: number; bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb: number } } | { kind: "b"; v: { cccccccccccccccccccccccccccccccc: number; dddddddddddddddddddddddddddddddd: number } };
    declare const s: Src;
    const t: { kind: string; v: number } = s;`,
  nullable: `
    declare const m: "a" | "b" | undefined;
    const t: number = m;`,
  flag: `
    declare const f: boolean | "z";
    const t: { n: 1 } = f;`,
});

const only = (name: string) => {
  expect(r[name]).toHaveLength(1);
  return r[name]![0]!;
};
const members = (e: Explained, row = 0) => e.result.issues[row]!.union!.members.map((m) => m.label);
const within = (e: Explained, row = 0) => e.result.issues[row]!.within!.members.map((m) => m.label);

describe("union mismatch grouping", () => {
  it("folds members that fail identically into one row that names every one of them", () => {
    const e = only("literals");
    expect(e.result.issues).toHaveLength(1);
    expect(members(e)).toEqual([`"copy"`, `"paste"`, `"cut"`, `"zoomIn"`]);
    expect(e.result.issues[0]).toMatchObject({ path: "", kind: "wrong-type", union: { name: "Name", size: 4 } });
    expect(e.result.issues[0]!.within).toBeUndefined();
    expect(e.result.issues[0]!.union!.decl).toBeTruthy();
    expect(headline(e)).toBe("1 mismatch");
  });

  it("keeps every member past the issue cap in the panel and the report, and samples them in the hover", () => {
    const e = only("huge");
    expect(members(e)).toHaveLength(90);
    expect(e.result.truncated).toBe(false);
    expect(e.result.incomplete).toBe(false);
    for (const out of [formatReport(e), panel(e).replace(/&quot;/g, '"').replace(/<[^>]+>/g, " ")]) {
      for (const k of many) expect(out).toContain(k);
    }
    // TypeScript calls the value `string`; the hover gives the name the required type uses too, never the list
    const hover = hoverMarkdown(e)!;
    expect(hover).not.toMatch(/"k\d+"/);
    expect(hover).toContain("matches the expected `key` property");
    expect(hover).toContain("[Open comparison](command:typetangle.showPanel");
    expect(formatReport(e)).toContain("actual: Key, expected: ");
    expect(panel(e)).not.toMatch(/90 members|class="chip"/);
    expect(inlineText(e)).toMatch(/^1 mismatch/);
  });

  it("groups a problem found inside several members, and leaves a different one on its own row", () => {
    const e = only("nested");
    expect(keys(e)).toEqual(["id|wrong-type", "id|wrong-type"]);
    const [grouped, single] = e.result.issues;
    expect(grouped).toMatchObject({ actual: "string", expected: "number", within: { size: 3 } });
    expect(within(e)).toHaveLength(2);
    // each member keeps the place its own property is declared
    expect(new Set(grouped!.within!.members.map((m) => m.loc?.start)).size).toBe(2);
    expect(single).toMatchObject({ actual: "boolean" });
    expect(whenText(single!.when!)).toBe('status === "legacy"');
    expect(headline(e)).toBe("2 mismatches");
    expect(formatReport(e)).toContain('When status === "ok" || status === "cached"');
  });

  it("says how many of the union fail when some members fit", () => {
    const e = only("partial");
    expect(members(e)).toEqual(["number", `"small"`, `"large"`]);
    expect(formatReport(e)).toContain("3 of 4 members incompatible");
  });

  it("does not merge members whose problems differ in kind or place", () => {
    const e = only("distinct");
    expect(keys(e)).toEqual(["(value)|wrong-type", "name|missing", "name|wrong-type"]);
    const grouped = e.result.issues.find((i) => i.union)!;
    expect(grouped.union!.members.map((m) => m.label)).toEqual([`"p"`, `"q"`]);
    for (const i of e.result.issues.filter((i) => i !== grouped)) expect(i.within).toMatchObject({ size: 4, members: [{}] });
  });

  it("does not merge two different types just because both abbreviate to {…}", () => {
    const e = only("sameAbbreviation");
    expect(e.result.issues.filter((i) => i.path === "v")).toHaveLength(2);
    expect(e.result.issues.some((i) => i.union)).toBe(false);
  });

  it("reports undefined separately from the grouped members", () => {
    const e = only("nullable");
    expect(e.result.issues.map((i) => i.kind)).toEqual(["maybe-undefined", "wrong-type"]);
    expect(members(e, 1)).toEqual([`"a"`, `"b"`]);
  });

  it("counts boolean as one member", () => {
    const e = only("flag");
    expect(members(e)).toEqual(["boolean", `"z"`]);
    expect(formatReport(e)).toContain("actual: boolean | \"z\"");
  });

  it("keeps both lists when a property's own union recurs inside several members", () => {
    const e = runCases({
      both: `
        declare const s: { kind: "a"; id: "x1" | "y1" } | { kind: "b"; id: "x1" | "y1" };
        const t: { kind: string; id: number } = s;`,
    }).both![0]!;
    expect(e.result.issues).toHaveLength(1);
    expect(members(e)).toEqual([`"x1"`, `"y1"`]);
    expect(within(e)).toHaveLength(2);
    expect(hoverMarkdown(e)).toMatch(/\*\*id\*\*.*x1.*y1.*\| \[`number`\]/);
    for (const out of [formatReport(e), panel(e)]) {
      const text = out.replace(/&quot;/g, '"');
      expect(text).toContain("x1");
      expect(text).toContain("y1");
      expect(text).not.toMatch(/\bIn \d|When /); // it holds for every variant: nothing to add
    }
  });

  it("picks the same closest target member as it would without grouping", () => {
    const e = runCases({
      closest: `
        declare const s: { id: "x" | "y" | "z"; name: number };
        const t: { id: number } | { name: string } = s;`,
    }).closest![0]!;
    // Three wrong values under \`id\` are still worse than one under \`name\`, even though both are one row.
    expect(e.result.issues.map((i) => i.path)).toEqual(["name"]);
  });

  it("still explains a grouped row under the default threshold, since it stands for several values", () => {
    expect(worthShowing(only("literals"))).toBe(true);
  });
});
