import { describe, it, expect } from "vitest";
import { clusters, combined, headline, hoverMarkdown, ordered, panelHtml, parentPath, plainTitle, summarize } from "../src/render.ts";
import { formatReport } from "../src/explain.ts";
import { runCases } from "./helpers.ts";
import type { Explained } from "../src/explain.ts";

const items = (list: Explained[]) => list.map((explained, index) => ({ explained, codeLine: `line ${explained.line}`, active: false, index }));
const body = (list: Explained[]) => panelHtml(items(list), "x.ts").replace(/<style>[\s\S]*<\/style>/, "");
/** The lines of a hover that are about a problem: all but the way to the panel. */
const rows = (md: string | undefined) => (md ?? "").split("\n").filter((l) => /\*\*/.test(l));

const r = runCases({
  mixed: `type T = { opt: string; id: number; need: boolean; cfg: { a: number; b: number } };
    declare const s: { opt: string | undefined; id: string; cfg: { a: string; b: string } };
    const t: T = s;`,
  wide: `type T = { a: number; b: number; c: number; d: number; e: number; f: number; g: number; h: number; i: number; j: number; k: number };
    declare const s: { a: string; b: string; c: string; d: string; e: string; f: string; g: string; h: string; i: string; j: string; k: string };
    const t: T = s;`,
  four: `type T = { a: number; b: number; c: number; d: number };
    declare const s: { a: string; b: string; c: string; d: string };
    const t: T = s;`,
  five: `declare const s: "a" | "b" | "c" | "d" | "e";
    const t: number = s;`,
  six: `declare const s: "a" | "b" | "c" | "d" | "e" | "f";
    const t: number = s;`,
  repeated: `type T = { id: number; k: string };
    declare function use(t: T): void;
    declare const x: { id: string; k: string };
    declare const y: { id: string; k: string; extra: 1 };
    use(x);
    use(y);`,
  literals: `declare function use(t: { id: number; k: string }): void;
    const x = {
      id: "one",
      k: "",
    };
    const y = {
      id: "one",
      k: "",
    };
    use(x);
    use(y);`,
  apart: `declare function one(t: { id: number; k: number }): void;
    declare function two(t: { id: number; k: number }): void;
    declare const x: { id: string; k: string };
    one(x);
    two(x);`,
});

describe("rows come in a predictable order", () => {
  it("follows the order the required type declares, so an undefined value is not buried", () => {
    expect(ordered(r.mixed![0]!.result.issues).map((i) => i.path)).toEqual(["opt", "id", "need", "cfg.a", "cfg.b"]);
  });
  it("keeps siblings together and loses none", () => {
    const groups = clusters(r.mixed![0]!.result.issues);
    expect(groups.find((c) => c.parent === "cfg")!.items.map((i) => i.path)).toEqual(["cfg.a", "cfg.b"]);
    expect(groups.flatMap((c) => c.items)).toHaveLength(r.mixed![0]!.result.issues.length);
  });
  it("does not split a path on a dot inside brackets or a parameter list", () => {
    expect(parentPath("a.b.c")).toBe("a.b");
    expect(parentPath('meta["a.b"]')).toBe("");
    expect(parentPath("run(x.y)")).toBe("");
    expect(parentPath("onClick(event).x")).toBe("onClick(event)");
    expect(parentPath("(value)")).toBe("");
  });
});

describe("the hover stands on its own", () => {
  it("shows three rows of a long list, starting with what TypeScript names, and links to the rest", () => {
    const md = hoverMarkdown(r.wide![0]!)!;
    expect(rows(md)).toHaveLength(3);
    expect(r.wide![0]!.ranges[0]!.told.names).toEqual(["a"]);
    expect(rows(md)[0]).toContain("**a**");
    expect(md).toContain("11 mismatches");
    expect(md).toContain("+8 more");
    expect(md).toContain("command:typetangle.showPanel?");
  });
  it("has the panel's columns", () => {
    for (const k of ["wide", "four", "mixed"] as const) expect(hoverMarkdown(r[k]![0]!)).toMatch(/Property<.*Actual<.*Expected</);
    expect(rows(hoverMarkdown(r.four![0]!))).toHaveLength(3);
  });
  it("says nothing about an unnamed union that fails as a whole: TypeScript wrote both types out", () => {
    for (const k of ["five", "six"] as const) expect(hoverMarkdown(r[k]![0]!)).toBeUndefined();
    expect(headline(r.six![0]!)).toBe("1 mismatch");
  });
  it("always offers the comparison, and leaves copy and report to the panel", () => {
    for (const k of ["wide", "mixed"] as const) {
      const md = hoverMarkdown(r[k]![0]!);
      expect(md).toContain("[Open comparison](command:typetangle.showPanel?");
      expect(md).not.toMatch(/copyReport|reportIssue/);
    }
    const html = body(r.wide!);
    for (const act of ["copy", "report"]) expect(html).toContain(`data-act="${act}" data-file=`);
  });
});

describe("cards that would be identical", () => {
  it("become one card that lists every line, with each TypeScript message", () => {
    expect(r.repeated).toHaveLength(2);
    const html = body(r.repeated!);
    expect(html.match(/<section class="card/g)).toHaveLength(1);
    expect(html.match(/class="goto site"/g)).toHaveLength(2);
    expect(html.match(/line \d+\n/g)).toHaveLength(2);
    // the cursor on either error lights the one card, and a link to either finds it
    const lit = panelHtml(items(r.repeated!).map((x, k) => ({ ...x, active: k === 1 })), "x.ts");
    expect(lit).toContain('class="card active"');
    for (const e of r.repeated!) expect(html).toMatch(new RegExp(`data-starts="[\\d ]*\\b${e.start}\\b`));
  });
  it("keep a link to each value's own offending line", () => {
    const list = r.literals!;
    const source = list.map((e) => e.result.issues[0]!.source!);
    const lineAt = (loc: { start: number }) => (loc.start === source[0]!.start ? 3 : 7);
    const html = panelHtml(items(list).map((x) => ({ ...x, lineAt })), "x.ts");
    expect(html.match(/<section class="card/g)).toHaveLength(1);
    for (const [k, line] of [3, 7].entries()) expect(html).toContain(`data-start="${source[k]!.start}" title="Go to line ${line}" aria-label="Go to line ${line}">L${line}</span>`);
  });
  it("stay apart when the expected types are declared in different places", () => {
    expect(body(r.apart!).match(/<section class="card/g)).toHaveLength(2);
  });
});

describe("panel rows", () => {
  it("say the kind to screen readers and tooltips, not in a column of its own", () => {
    const html = body(r.mixed!);
    for (const kind of ["Wrong type", "Missing", "May be undefined"]) expect(html).toContain(`<span class="sr">${kind}: </span>`);
    expect(html).toContain('<span class="absent">Missing</span>');
  });
  it("keeps a long union behind its count, with every member on the page", () => {
    const many = Array.from({ length: 20 }, (_, i) => `"m${i}"`).join(" | ");
    const e = runCases({ u: `declare const s: ${many};\nconst t: number = s;` }).u!;
    const html = body(e);
    expect(html).toContain(">all 20 members</button>");
    expect(html).toContain('<li class="fold" data-k=');
    expect(html.split('<div class="all"')[0]).not.toContain('class="chip"'); // none until asked for
    expect(html).toContain('aria-expanded="false" aria-controls="m0"');
    const all = html.split('<div class="all" id="m0" hidden>')[1]!;
    for (let i = 0; i < 20; i++) expect(all).toContain(`&quot;m${i}&quot;`);
  });
});

describe("order within a card", () => {
  const e = runCases({
    nest: `type T = { customer: { email: string; address: { zip: string } }; items: { tags: number }; id: number };
      declare const s: { customer: { email: string | undefined; address: {} }; items: {}; id: string };
      const t: T = s;`,
    twice: `type T = { a: number; when: number; z: number };
      declare const s: { a: string; when: "x" | "y" | undefined; z: string };
      const t: T = s;`,
  });
  it("keeps one object's problems together even when their urgency differs", () => {
    const paths = ordered(e.nest![0]!.result.issues).map((i) => i.path);
    expect(paths).toEqual(["customer.email", "customer.address.zip", "items.tags", "id"]);
  });
  it("says two findings about one property in one row, keeping both reasons", () => {
    const found = e.twice![0]!.result.issues;
    expect(found.filter((i) => i.path === "when").map((i) => i.kind).sort()).toEqual(["maybe-undefined", "wrong-type"]);
    const [row, ...more] = ordered(found).filter((i) => i.path === "when");
    expect(more).toHaveLength(0);
    expect(row).toMatchObject({ kind: "wrong-type", also: "may also be undefined" });
    for (const out of [body(e.twice!), hoverMarkdown(e.twice![0]!), formatReport(e.twice![0]!)]) {
      expect(out).toMatch(/undefined/);
      for (const member of ["x", "y"]) expect(out).toMatch(new RegExp(`(&quot;|&#34;|")${member}(&quot;|&#34;|")`));
    }
    expect(headline(e.twice![0]!)).toBe("3 mismatches");
  });
});

describe("one row is never two different findings", () => {
  const base = { path: "a", expected: "number" };
  const wrong = { ...base, kind: "wrong-type" as const, actual: "string" };
  const maybe = { ...base, kind: "maybe-undefined" as const, actual: "string | undefined" };
  it("joins the two halves of one value", () => {
    expect(combined([wrong, maybe])).toEqual([{ ...wrong, actual: "string | undefined" }]);
  });
  it.each([
    ["another property", { ...maybe, path: "b" }],
    ["another expected type", { ...maybe, expected: "boolean" }],
    ["another declaration", { ...maybe, target: { file: "t.ts", start: 4 } }],
    ["counted array elements", { ...maybe, elements: { count: 2, of: 9 } }],
    ["a value that does not contain the wrong one", { ...maybe, actual: "Date | undefined" }],
  ])("keeps %s apart", (_why, other) => {
    expect(combined([wrong, other])).toEqual([wrong, other]);
  });
});

describe("a card title says what is wrong", () => {
  const t = runCases({
    scalar: `const p: { port: number; host: string } = { port: "1", host: "h" };`,
    two: `declare const s: { port: string; host: number };
      const t: { port: number; host: string } = s;`,
    mixed: `declare const s: { customType: string };
      const t: { custom: { name: string } } = s;`,
    many: `type T = { a: number; b: number; c: number; d: number; e: number; f: number };
      declare const s: { a: string; b: string; c: string; d: string; e: string; f: string };
      const t: T = s;`,
    long: `type T = { automaticallyArchiveInactiveProjectsAfterDays: number; organizationDisplayNameForInvoicesAndLegalDocuments: number; id: number };
      declare const s: { automaticallyArchiveInactiveProjectsAfterDays: string; organizationDisplayNameForInvoicesAndLegalDocuments: string; id: string };
      const t: T = s;`,
    either: `type R = { id: string } | { id: boolean };
      declare const s: R;
      const t: { id: number } = s;`,
    value: `declare const s: "a" | "b" | "c";
      const t: number = s;`,
    props: `declare const s: { x: number }; s.y; s.zed;`,
  });
  const title = (k: string) => plainTitle(summarize(t[k]![0]!));
  it("names the property and what is wrong with it", () => {
    expect(title("scalar")).toBe("port has the wrong type");
    expect(title("mixed")).toBe("custom is missing");
    expect(title("value")).toBe("t has the wrong type");
  });
  it("names what was compared and counts, rather than listing properties that are right below", () => {
    expect(title("two")).toBe("t: { port: number; host: string } · 2 mismatches");
    expect(title("many")).toBe("t: T · 6 mismatches");
    expect(title("long")).toBe("t: T · 3 mismatches");
    expect(title("props")).toBe("{ x: number; } · 2 properties don't exist");
  });
  it("is the card's heading, not a count of places", () => {
    const html = body([...t.two!, ...t.many!]);
    expect(html).toContain('<code>t</code></span><code>: </code><code>{ port: number; host: string }</code><span class="count"> · 2 mismatches</span></h3>');
    expect(html).not.toMatch(/class="context">\d+ mismatches/);
    expect(html).not.toContain("Same mismatch in");
  });
});

describe("usable without a mouse or a screen", () => {
  it("has no table roles that its disclosure widgets would break, and says where a type link goes", () => {
    const html = body([...r.mixed!, ...r.apart!]);
    expect(html).not.toContain("role=\"table\"");
    expect(html).not.toContain("⤴");
    expect(html).toContain('aria-label="number, go to declaration"');
    expect(html).toContain('<span class="lbl">actual </span>');
    expect(html).toContain('<span class="lbl">expected </span>');
    expect(html.indexOf('class="lbl">actual')).toBeLessThan(html.indexOf('class="lbl">expected'));
  });
});
