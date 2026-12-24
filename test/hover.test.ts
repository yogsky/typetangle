/**
 * The hover has to be enough to understand the error without reading TypeScript's message, and stays away where that message
 * is a plain sentence. These pin where the line is, that nothing it says is false, and that the panel has what it leaves out.
 */
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { explainAll, virtualProgram, type Explained } from "../src/explain.ts";
import { toldBy } from "../src/native.ts";
import { functionOf, readable, splitLabel } from "../src/path.ts";
import { conditionOf, hoverMarkdown, panelHtml, plainContext, worthShowing } from "../src/render.ts";
import { whenText } from "../src/when.ts";
import { Session } from "../src/session.ts";
import { runCases } from "./helpers.ts";

/** What a person reads: no link targets, tags or emphasis. A member marked as not fitting stands in ‹›. */
const plain = (md: string | undefined) =>
  md === undefined ? undefined : md.replace(/<strong>(.*?)<\/strong>/g, "‹$1›").replace(/<\/?(?:span|code)[^>]*>/g, "").replace(/\[(`[^`]*`|`` .*? ``|\*\*.*?\*\*|(?:&#\d+;|[\w ‹›])+)\]\(command:[^)]*\)/g, "$1").replace(/[*`]/g, "").replace(/&#(\d+);/g, (_m, c) => String.fromCharCode(+c)).replace(/&ensp;/g, "").replace(/ +/g, " ").trim();
/** Its lines; a row of the comparison is `name | actual | expected`, and a note under one of them a line of its own that says which. */
const lines = (e: Explained, at?: number) =>
  plain(hoverMarkdown(e, at))
    ?.split(/\s*\n/)
    .filter((l) => !/^\|:-|^\| \| Property/.test(l))
    .map((l) => l.replace(/( ·)? ?Open comparison$/, "").replace(/^\| \$\([\w-]+\) \| (.*) \|$/, "$1").replace(/^\| \| \| (\S.*) \| \|$/, "↳ Actual: $1").replace(/^\| \| \| \| (.*) \|$/, "↳ Expected: $1").replace(/\\\|/g, "|"))
    .filter(Boolean);
/** The explanation of a squiggle in an example: the first one that starts at this text on the line. */
const hoverAt = (file: string, line: number, text: string) => {
  const list = session.explain(path.join(dir, file));
  const source = ts.sys.readFile(list[0]!.fileName)!;
  const start = source.indexOf(text, source.split("\n").slice(0, line - 1).join("\n").length + 1);
  const e = list.find((x) => x.ranges.some((r) => r.start === start));
  expect(e, `${text} on line ${line} has an error`).toBeDefined();
  return lines(e!, start);
};
const only = (source: string) => {
  const list = runCases({ one: source }).one!;
  expect(list).toHaveLength(1);
  return list[0]!;
};
const page = (e: Explained) => panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], "x.ts");

const dir = path.resolve("test/fixtures");
const session = new Session();
const cache = new Map<string, Explained[]>();
const example = (file: string, line: number) => {
  if (!cache.has(file)) cache.set(file, session.explain(path.join(dir, file)));
  return cache.get(file)!.find((e) => (e.sites ?? [e]).some((s) => s.line === line))!;
};

describe("the cases from manual testing", () => {
  it.each([
    ["10-missing-property.ts", 14, ["Did you mean change.accumulated?"]],
    ["10-missing-property.ts", 27, ["Exists when ok === true"]],
    ["09-union-mismatch.ts", 21, ['id | string | number', '↳ Actual: When status === "ok" || status === "cached"', 'id | boolean | number', '↳ Actual: When status === "legacy"']],
    ["09-union-mismatch.ts", 25, ['width | ‹number› | { px: number; } | ‹"small"› | ‹"large"› | { px: number; }']],
    ["09-union-mismatch.ts", 13, ["ShortcutName matches the expected name property"]],
    ["21-moved-result.ts", 12, ["Exists at size.width"]],
    ["21-moved-result.ts", 26, ["width and height exist under size"]],
  ])("%s:%i", (file, line, wanted) => {
    const e = example(file, line);
    expect(lines(e)).toEqual(wanted);
    expect(hoverMarkdown(e)).toContain("[Open comparison](command:typetangle.showPanel?");
  });
});

describe("which findings belong to a squiggle", () => {
  it("is given whole, with what TypeScript already named first", () => {
    const e = only(`declare const s: { a: string; b: string; c: { d: string } }; const t: { a: number; b: number; c: { d: number } } = s;`);
    expect(e.ranges[0]!.told.names).toEqual(["a"]);
    expect(lines(e)).toEqual(["a | string | number", "b | string | number", "c.d | string | number"]);
  });
  it("leaves out what has an error of its own, on the same card or not", () => {
    const e = only(`const t: { a: number; b: number } = { a: "1", b: "2" };`);
    expect(e.ranges).toHaveLength(2);
    for (const r of e.ranges) expect(lines(e, r.start)).toEqual(["1 other issue in t"]);
    for (const p of ["a", "b"]) expect(page(e)).toContain(`title="${p}"`);
  });
  it("keeps the two halves of one mistake together: the name that is not expected and the similar one that is missing", () => {
    expect(lines(example("17-closest-variant.ts", 16))).toEqual(['When type === "custom"', "customType | Supplied | No such property", "custom | Missing | { name: string; }", "↳ Actual: Similar property: customType · incompatible type"]);
  });
  it("only counts another mismatch nearby, even one that TypeScript reports nowhere", () => {
    const e = example("04-action-union.ts", 20);
    expect(e.result.issues.map((i) => i.path)).toEqual(["payload.token", "payload.roles[0]"]);
    expect(lines(e)).toEqual(["1 other issue in action"]);
    expect(page(e)).toContain('title="payload.token"');
  });
  it("is the property it is on, not the card: each error of a settings object has its own hover or none", () => {
    const at = (line: number, text: string) => hoverAt("06-big-config.ts", line, text);
    expect(at(17, "tls")).toEqual(["server.tls.key | Missing | string"]);
    expect(at(21, "password")).toEqual(["Did you mean pass?"]);
    for (const [line, text] of [[17, "port"], [20, '"okta"'], [24, "level"], [25, "sampleRate"]] as const) expect(at(line, text)).toEqual(["5 other issues in settings"]);
    const e = example("06-big-config.ts", 17);
    expect(page(e)).toContain("6 mismatches");
    for (const p of ["server.port", "server.tls.key", "auth.providers[1]", "mail.smtp.password", "logging.level", "telemetry.sampleRate"]) expect(page(e)).toContain(`title="${p}"`);
  });
  it("follows the squiggle into variables, arrays and index signatures, where the declarations are elsewhere", () => {
    const e = only(`declare const bad: { a: { n: string }; b: string }; const t: { x: { a: { n: number }; b: number }; y: { n: number }; list: { n: { k: number } }[]; m: Record<string, { n: { k: number } }> } = { x: bad, y: { n: "1" }, list: [{ n: { k: 1 } }, { n: { k: "2" } }], m: { q: { n: { k: "3" } } } };`);
    expect(e.ranges.map((r) => r.path)).toEqual(["x", "y.n", "list[1].n.k", "m.q.n.k"]);
    expect(lines(e, e.ranges[0]!.start)).toEqual(["x · 2 mismatches", "a.n | string | number", "b | string | number"]);
    for (const r of e.ranges.slice(1)) expect(lines(e, r.start)).toEqual(["4 other issues in t"]);
  });
  it("shows both when two properties have the same name", () => {
    const e = only(`declare const s: { a: { id: string }; id: string }; const t: { a: { id: number }; id: number } = s;`);
    expect(e.ranges[0]!.told.names).toEqual(["a", "id"]);
    expect(lines(e)).toEqual(["a.id | string | number", "id | string | number"]);
  });
});

describe("a comparison that stands on its own", () => {
  const long = (from: string, to: string) => `declare const s: { ${from} }; const t: { ${to} } = s;`;
  it.each([
    ["01-order-api.ts", 26, ["8 mismatches", "id | string | number", 'status | "open" | "paid" | ‹"refunded"› | "open" | "paid" | "shipped"', "customer.email | string | ‹undefined› | string", "+5 more"]],
    ["02-zod-vs-api.ts", 23, ["6 mismatches", "id | string | number", "email | string | ‹undefined› | string", "address.zip | Missing | string", "+3 more"]],
    ["05-form-control.tsx", 15, ["control<TFieldValues> · 3 mismatches", "email | number | string", "address | Missing | { street: string; zip: number; }", "tags | Missing | string[]"]],
  ])("%s", (file, line, wanted) => {
    expect(lines(example(file, line))).toEqual(wanted);
  });
  it("counts what the panel counts for the same error", () => {
    for (const [file, line] of [["01-order-api.ts", 26], ["02-zod-vs-api.ts", 23], ["14-deep-and-long.ts", 25]] as const) {
      const e = example(file, line);
      const [, n] = /^(\d+) mismatches/.exec(lines(e)![0]!)!;
      expect(page(e)).toContain(`${n} mismatches`);
      expect(lines(e)!.at(-1)).toBe(`+${+n! - 3} more`);
    }
  });
  it("has the panel's columns, and never starts in the middle of a thought", () => {
    for (const file of ts.sys.readDirectory(dir, [".ts", ".tsx"], undefined, ["*"])) {
      for (const e of session.explain(file)) {
        for (const r of e.ranges) {
          const md = hoverMarkdown(e, r.start);
          expect(md ?? "").not.toMatch(/^Also\b/);
          if (md?.includes("|:-")) expect(plain(md)).toMatch(/^\| \| Property \| Actual \| Expected \|$/m);
        }
      }
    }
  });
  it("shows up to three rows and counts the rest", () => {
    const n = (k: number) => lines(only(long([..."abcde"].slice(0, k).map((p) => `${p}: string`).join("; "), [..."abcde"].slice(0, k).map((p) => `${p}: number`).join("; "))))!;
    expect(n(3)).toHaveLength(3);
    expect(n(4)).toEqual(["4 mismatches", "a | string | number", "b | string | number", "c | string | number", "+1 more"]);
  });
  it("always has the mismatch TypeScript names, wherever it comes in the order", () => {
    const e = only(long("a: string; b: string; c: string; d: string", "a: number; b: number; c: number; d: number"));
    const told = { ...e.ranges[0]!.told, names: ["d"] };
    expect(lines({ ...e, ranges: [{ ...e.ranges[0]!, told }] })![1]).toBe("d | string | number");
  });
  it("writes types out as far as it takes to see the difference", () => {
    const shape = [..."abcdefgh"].map((p) => `${p}: string`).join("; ");
    const e = only(`class A { private x = 1; ${shape} } class B { private x = 1; ${shape} } declare const s: { v: { q: A } }; const t: { v: { q: B } } = s;`.replace(/: string/g, "!: string"));
    const [, has, needs] = lines(e)![0]!.split(" | ");
    expect(has).not.toBe(needs);
  });
});

describe("silence", () => {
  it.each([
    ["one plain value", `declare const s: string; const t: number = s;`],
    ["a wrong property with a squiggle of its own", `const t: { id: number } = { id: "1" };`],
    ["a literal that is not one of the choices", `const t: { role: "admin" | "user" } = { role: "root" };`],
    ["missing properties TypeScript lists in full, between named types", `interface T { a: number; b: number } const s = [1]; const t: T = s;`],
    ["a union without a name", `declare const s: "a" | "b"; const t: { k: string } = s;`],
    ["a name that does not say where the value belongs", `type N = "a" | "b"; declare const s: N; const t: { k: string } = s;`],
    ["the one member that fails", `declare const s: "a" | "b" | 1; const t: "a" | "b" = s;`],
  ])("for %s, with the panel intact", (_why, source) => {
    const e = only(source);
    expect(hoverMarkdown(e)).toBeUndefined();
    expect(page(e)).toContain('<ul class="rows">');
  });
  it("does not depend on how long the message is", () => {
    const choice = `"${"aVeryLongChoiceIndeed".repeat(12)}"`;
    const long = only(`declare const s: string; const t: ${choice} = s;`);
    expect(long.native.length).toBeGreaterThan(240);
    expect(worthShowing(long)).toBe(true); // still a card
    expect(hoverMarkdown(long)).toBeUndefined();
    const short = only(`declare const s: { id: string }; const t: { id: number } = s;`);
    expect(short.native.length).toBeLessThan(240);
    expect(lines(short)).toEqual(["id | string | number"]);
  });
  it("is not kept when TypeScript explains itself through the parts of a type", () => {
    expect(lines(only(`declare const s: { a: { b: { c: string } } }; const t: { a: { b: { c: number } } } = s;`))).toEqual(["a.b.c | string | number"]);
    expect(lines(only(`declare const s: { rows: { id: string }[] }; const t: { rows: { id: number }[] } = s;`))).toEqual(["rows[].id | string | number"]);
  });
  it("is not kept for properties missing past the ones TypeScript lists", () => {
    const names = ["a", "b", "c", "d", "e", "f", "g"];
    const e = only(`const s = {}; const t: { ${names.map((n) => `${n}: 1`).join("; ")} } = s;`);
    const told = e.ranges[0]!.told.missing;
    expect(told.length).toBeLessThan(names.length);
    expect(lines(e)).toEqual(["7 mismatches", "a | Missing | 1", "b | Missing | 1", "c | Missing | 1", "+4 more"]);
  });
});

describe("a property wrong in several variants", () => {
  const V = (rest: string, want = "{ id: number }") => only(`declare const r: { s: "a"; id: string } | { s: "b"; id: boolean } | ${rest}; const t: ${want} = r;`);
  it("says how many when some variants are fine", () => {
    expect(lines(V(`{ s: "c"; id: number }`))).toEqual(['id | string | number', '↳ Actual: When s === "a"', 'id | boolean | number', '↳ Actual: When s === "b"']);
  });
  it("does not say so when all are wrong", () => {
    expect(lines(V(`{ s: "c"; id: null }`))![0]).not.toContain("variants");
  });
  it("stays apart when different things are required", () => {
    const e = only(`declare const r: { s: "a"; id: string } | { s: "b"; id: boolean }; const t: { s: "a"; id: number } | { s: "b"; id: bigint } = r;`);
    expect(lines(e)).toEqual(['id | string | number', '↳ Actual: When s === "a"', 'id | boolean | bigint', '↳ Actual: When s === "b"']);
  });
  it("stays apart when the same name sits in different places", () => {
    const e = only(`declare const r: { x: { id: string } | { id: boolean }; id: string }; const t: { x: { id: number }; id: number } = r;`);
    expect(lines(e)).toEqual(expect.arrayContaining([expect.stringMatching(/^x\.id \| boolean .*\| number$/)]));
    expect(lines(e)).toEqual(expect.arrayContaining([expect.stringMatching(/^id \| string \| number$/)]));
  });
  it("keeps a row for each in the panel", () => {
    expect(page(V(`{ s: "c"; id: number }`)).match(/class="r item/g)).toHaveLength(2);
  });
});

describe("when a property exists", () => {
  const when = (union: string, setup = "") => {
    const source = `${setup}\nexport type R = ${union};\nexport const f = (r: R) => r.v;`;
    return { source, e: runCases({ one: source }).one![0]! };
  };
  it.each([
    [`{ ok: true; v: 1 } | { ok: false; e: 1 }`, "ok === true", ""],
    [`{ k: "a"; v: 1 } | { k: "b"; v: 2 } | { k: "c" }`, 'k === "a" || k === "b"', ""],
    [`{ k: "a"; v: 1 } | { k: "b"; v: 1 } | { k: "c"; v: 1 } | { k: "d" }`, 'k !== "d"', ""],
    [`{ k: "a" | "b"; v: 1 } | { k: "c" }`, 'k === "a" || k === "b"', ""],
    [`{ n: 1; k: "a"; v: 1 } | { n: 1; k: "b" }`, 'k === "a"', ""],
    [`{ k: E.A; v: 1 } | { k: E.B }`, "k === E.A", "enum E { A, B }"],
  ])("%s", (union, condition, setup) => {
    const { e, source } = when(union, setup);
    expect(whenText(e.result.issues[0]!.onMembers!.when!)).toBe(condition);
    expect(lines(e)).toEqual([`Exists when ${condition}`]);
    // The compiler agrees, both ways: with the test `v` is there, without it it never is. (It does not rule a variant out
    // by two comparisons that each cover half of its property, so that one is only checked the first way.)
    const otherwise = union.includes('"a" | "b"') ? "" : "const none: Extract<typeof r, { v: unknown }> extends never ? true : false = true; void none;";
    const test = condition.replace(/(^|\|\| )(\w+) (===|!==)/g, "$1r.$2 $3");
    const { program, fileNames } = virtualProgram({ "when.ts": `${source.replace(/export const f.*/, "")}\nexport const f = (r: R) => { if (${test}) { r.v; } else { ${otherwise} } };` });
    expect(program.getSemanticDiagnostics(program.getSourceFile(fileNames[0]!)).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"))).toEqual([]);
  });
  it.each([
    ["the value is on both sides", `{ k: "a"; v: 1 } | { k: "a"; w: 1 }`, ""],
    ["it may be absent", `{ ok?: true; v: 1 } | { ok: false }`, ""],
    ["one side can be anything", `{ k: "a"; v: 1 } | { k: string }`, ""],
    ["one variant does not have it", `{ k: "a"; v: 1 } | { k: "b" } | { w: 1 }`, ""],
    ["an enum member and a number are the same value", `{ k: E.A; v: 1 } | { k: 0 }`, "enum E { A, B }"],
  ])("is not claimed when %s", (_why, union, setup) => {
    const { e } = when(union, setup);
    expect(e.result.issues[0]!.onMembers!.when).toBeUndefined();
    expect(hoverMarkdown(e)).toBeUndefined();
    expect(page(e)).toContain("Only on");
  });
  it("falls back to the variants' names", () => {
    expect(lines(only(`interface A { v: 1 } interface B { w: 1 } const f = (r: A | B) => r.v;`))).toEqual(["Only on A"]);
  });
});

describe("a note under a type", () => {
  const V = (n: number) => Array.from({ length: n }, (_, k) => `{ k: "${k}"; v${k}: 1; id: ${["string", "boolean", "bigint", "symbol", "null", "Date", "string[]"][k]} }`).join(" | ");
  const rowsOf = (e: Explained) => hoverMarkdown(e)!.split("\n").filter((l) => l.startsWith("|")).slice(2).map((l) => l.split(/(?<!\\)\|/).slice(1, -1).map((c) => c.trim()));
  it("has a row of its own right after its mismatch, with nothing else in it", () => {
    const rows = rowsOf(only(`declare const s: ${V(2)}; const t: { id: number } = s;`));
    expect(rows.map((r) => r.map((c) => c !== ""))).toEqual([[true, true, true, true], [false, false, true, false], [true, true, true, true], [false, false, true, false]]);
    expect(rows.flat().join()).not.toContain("<br>");
  });
  it("is not a mismatch: neither the total nor the limit counts it", () => {
    const e = only(`declare const s: { a: ${V(7)} }; const t: { a: { id: number } } = s;`);
    const total = e.result.issues.length;
    const rows = rowsOf(e);
    const shown = rows.filter((r) => r[0]).length;
    expect(total).toBe(7);
    expect(rows.length).toBe(2 * shown);
    expect(lines(e)![0]).toBe(`a · ${total} mismatches`);
    expect(plain(hoverMarkdown(e))).toContain(`+${total - shown} more`);
  });
});

describe("where a missing property is", () => {
  it("is a question when only the name is alike, and says nothing where TypeScript already asked", () => {
    expect(lines(only(`declare const u: { change: { total: number } }; u.totalChange;`))).toEqual(["Did you mean change.total?"]);
    expect(hoverMarkdown(only(`declare const u: { userName: string }; u.usrName;`))).toBeUndefined();
  });
  it("is one sentence only when all of it is under the same parent; otherwise each row says where, with its type", () => {
    const e = only(`declare const v: { size: { w: number; h: number }; at: { x: number } }; const t: { w: number; h: number; x: number } = v;`);
    expect(lines(e)).toEqual(["w | Missing | number", "↳ Actual: Exists at size.w", "h | Missing | number", "↳ Actual: Exists at size.h", "x | Missing | number", "↳ Actual: Exists at at.x"]);
    expect(lines(only(`declare const v: { size: { w: number; h: number } }; const t: { w: number; h: number } = v;`))).toEqual(["w and h exist under size"]);
    expect(lines(only(`declare const v: { size: { w: number } }; const t: { w: number } = v;`))).toEqual(["w exists at size.w"]);
    const md = hoverMarkdown(e)!;
    for (const i of e.result.issues.filter((i) => i.alternatives)) expect(md).toContain(encodeURIComponent(JSON.stringify([i.alternatives![0]!.loc!.file, i.alternatives![0]!.loc!.start])));
  });
  it("does not count a guess among them", () => {
    const e = only(`declare const v: { size: { w: number }; customType: string }; const t: { w: number; custom: { n: 1 } } = v;`);
    expect(lines(e)).toEqual(["w | Missing | number", "↳ Actual: Exists at size.w", 'custom | Missing | { n: 1; }', '↳ Actual: Similar property: customType · incompatible type']);
  });
});

describe("warnings", () => {
  it("say a call is overloaded", () => {
    expect(lines(example("19-not-explained.ts", 19))).toEqual(["width | string | number", "height | string | number", "Overloaded call: compared with one overload."]);
  });
  it("say the analysis is incomplete", () => {
    const e = only(`declare const s: { a: string; b: string }; const t: { a: number; b: number } = s;`);
    const text = plain(hoverMarkdown({ ...e, result: { ...e.result, incomplete: true, truncated: true } }))!;
    expect(text).toContain("some mismatches may be missing");
    expect(text).toMatch(/\+ ?more/);
  });
});

describe("callbacks", () => {
  const e = () => example("13-callbacks.ts", 10);
  it("say what is accepted and what has to be, and never look like a call", () => {
    expect(lines(e())).toEqual([
      "onRoleChanged · 3 mismatches",
      "return value | void | Promise<void>",
      "event.memberId | Accepts number | Must accept string",
      "event.changes | Requires Record<string, boolean> | Not passed in",
    ]);
    expect(lines(example("13-callbacks.ts", 16))).toEqual(["listen › topic | Accepts number | Must accept T", "↳ Expected: T extends string"]);
    expect(lines(example("13-callbacks.ts", 20))).toEqual(["schedule › run › attempt.count | string | number"]);
  });
  it("are one group in the panel: what comes back and what goes in", () => {
    const html = page(e());
    const group = /<details class="group"[\s\S]*?<\/details>/.exec(html)![0];
    expect(group).toContain('title="onRoleChanged"');
    for (const p of ["onRoleChanged › return value", "onRoleChanged › event.memberId", "onRoleChanged › event.changes"]) expect(group).toContain(`title="${p}"`);
    expect(group).not.toContain("onRemoved");
    expect(html.replace(/<details><summary>Details[\s\S]*?<\/details>/g, "")).not.toMatch(/onRoleChanged\(|\)\(/);
  });
  it("of different functions are never one group", () => {
    const html = page(only(`declare const s: { a: (x: number) => string; b: (x: number) => string }; const t: { a: (x: string) => number; b: (x: string) => number } = s;`));
    expect(html.match(/<details class="group"/g)).toHaveLength(2);
  });
});

describe("the panel's one layout", () => {
  const card = (line: number) => {
    const e = example("13-callbacks.ts", line);
    const text = ts.sys.readFile(e.fileName)!;
    return panelHtml([{ explained: e, codeLine: "", active: false, index: 0, lineAt: (l) => text.slice(0, l.start).split("\n").length }], "x.ts").replace(/<style>[\s\S]*<\/style>/, "");
  };
  it("has the same columns for one mismatch as for four, actual first", () => {
    for (const line of [10, 16, 20]) {
      const html = card(line);
      expect(html).toContain("<span>Property</span><span>Actual</span><span>Expected</span>");
      expect(html).not.toMatch(/<dl|class="r[^>]*style=/);
      expect(html.indexOf('class="now"')).toBeLessThan(html.indexOf('class="exp"'));
    }
  });
  it("gives a line only where it differs from the card's", () => {
    expect(card(10)).not.toContain(">L10<");
    expect(card(10)).toContain(">L11<");
    expect(card(16)).toContain(">L15<"); // where the listener that has to change is
  });
  it("keeps a function's signature in Details and its constraint in the row", () => {
    const [row, details] = card(16).split("<summary>Details</summary>");
    expect(row).not.toContain("=&gt;");
    expect(row).toContain("T extends string");
    expect(details).toContain("listen: &lt;T extends string&gt;(topic: T) =&gt; void");
  });
  it("still says which variant a single row was compared with", () => {
    expect(conditionOf(example("17-closest-variant.ts", 15).result.issues[0]!)).toEqual(["When ", { code: 'type === "custom"' }]);
    expect(page(example("17-closest-variant.ts", 15))).toMatch(/<span class="note">When <code>(?:<span class="nw">)?type ===/);
  });
});

describe("which variant of a union a value is compared with", () => {
  const big = [..."abcdefghij"].map((p) => `${p}: number`).join("; ");
  const notes = (e: Explained) => [...new Set(e.result.issues.map((i) => plainContext(conditionOf(i) ?? [])))];
  it("is the one its tag names, and is said to be so", () => {
    expect(notes(example("04-action-union.ts", 20))).toEqual(['When type === "user/login"']);
    expect(notes(only(`enum K { A, B } const t: { k: K.A; a: 1 } | { k: K.B; b: 1 } = { k: K.A, b: 1 };`))).toEqual(["When k === K.A"]);
  });
  it("is still that one when so much is missing that another looks closer", () => {
    // Used to be compared with Small, which told the reader to change "big" to "small". TypeScript says Big.
    const e = only(`interface Big { type: "big"; ${big} } interface Small { type: "small"; x: number } interface Src { type: "big"; x: number } declare const s: Src; const t: Big | Small = s;`);
    expect(e.native).toContain("from type 'Big'");
    expect(e.result.issues).toMatchObject([{ path: "", actual: "Src", expected: "Big" }]);
  });
  it("follows the first tag when two contradict each other, as TypeScript does", () => {
    const e = only(`declare const s: { type: "b"; on: false; p: 1 }; const t: { type: "a"; on: false; p: 1 } | { type: "b"; on: true; q: 1 } = s;`);
    expect(e.native).toContain('type: "b"; on: true');
    expect(e.result.issues.map((i) => i.path)).toEqual(["on", "q"]);
  });
  it("is only the closest one when no tag settles it, and the hover says so", () => {
    for (const source of [`{ p: "1"; r: "1" }`, `{ type: "c"; p: 1; r: 1 }`, `{ type: string; p: 1; r: 1 }`]) {
      const e = only(`declare const s: ${source}; const t: { type: "a"; p: 1; r: 1 } | { type: "b"; q: 1 } = s;`);
      expect(notes(e).join()).toContain("Closest variant: ");
      expect(notes(e).join()).not.toContain("When");
    }
    expect(lines(only(`declare const s: { p: "1"; r: "1" }; const t: { type: "a"; p: 1; r: 1 } | { type: "b"; q: 1 } = s;`))).toContainEqual(expect.stringMatching(/Closest variant: /));
  });
});

describe("the type in a heading", () => {
  const heading = (e: Explained) => /<h3[\s\S]*?<\/h3>/.exec(page(e))![0];
  const typed = (h: string) => [...h.matchAll(/(?:data-start="(\d+)"[^>]*>)?<code class="t-type">([^<]*)/g)].map((m) => [m[2], m[1] === undefined ? undefined : +m[1]]);
  it("leads to its declaration, apart from the variable and the count", () => {
    const e = example("01-order-api.ts", 26);
    const source = ts.sys.readFile(e.fileName)!;
    expect(typed(heading(e))).toEqual([["Order", /(?:interface|type) Order\b/.exec(source)!.index + /(?:interface|type) /.exec(source.slice(/(?:interface|type) Order\b/.exec(source)!.index))![0].length]]);
    expect(heading(e)).toMatch(/class="goto" data-file="[^"]*01-order-api\.ts"[^>]*><code>order<\/code>/);
    expect(heading(e)).toContain('<span class="count"> · 8 mismatches</span>');
    expect(heading(example("06-big-config.ts", 17))).toMatch(/class="goto type"[^>]*><code class="t-type">Settings</);
  });
  it("is told by the checker, not by its spelling", () => {
    const two = "declare const s: { a: string; b: string }[]; const Value: ";
    const h = heading(only(`interface lower<T> { a: T; b: T } ${two}Array<lower<number>> = s;`));
    // The library's Array is a type but has nowhere to go; the variable is capitalised and is no type.
    expect(typed(h)).toEqual([["Array", undefined], ["lower", expect.any(Number)]]);
    expect(h).toContain("<code>Value</code>");
    expect(typed(heading(only(`${two}{ a: number; b: number }[] = s;`)))).toEqual([]);
  });
  it("is the declaration behind an import", () => {
    const { program } = virtualProgram({ "use.ts": `namespace N { export interface Far { a: number; b: number } }\nimport Near = N.Far;\ndeclare const s: { a: string; b: string };\nexport const t: Near = s;` });
    expect(typed(heading(explainAll(program)[0]!))).toEqual([["Near", "namespace N { export interface ".length]]);
  });
  it("takes its color from the theme, and is plain text without one", () => {
    expect(page(example("01-order-api.ts", 26))).toContain(".t-type,.type .t-type{color:var(--vscode-symbolIcon-interfaceForeground,var(--code))}");
  });
});

describe("reading the parts", () => {
  it("takes from a message only what its structure says", () => {
    const next = (messageText: string, code: number, inner?: ts.DiagnosticMessageChain[]): ts.DiagnosticMessageChain => ({ messageText, code, category: 1, ...(inner ? { next: inner } : {}) });
    expect(toldBy(next("Type 'X' is not assignable to type 'Y'.", 2322, [next("The types of 'a.b' are incompatible between these types.", 2200)]), 2322)).toMatchObject({ names: ["a", "b"], source: "X", structural: true });
    // The same words under a code it does not know state nothing, and count as hard to read.
    expect(toldBy("Types of property 'a' are incompatible.", 9999)).toMatchObject({ names: [], missing: [], structural: true });
    expect(toldBy(next("Type 'A | B' is not assignable to type 'B'.", 2322, [next("Type 'A' is not assignable to type 'B'.", 2322)]), 2322).structural).toBe(false);
    expect(toldBy("Property 'k' is missing in type 'A' but required in type 'B'.", 2741).structural).toBe(false);
    expect(toldBy("Property 'k' is missing in type '{ a: 1; }' but required in type 'B'.", 2741).structural).toBe(true);
    expect(toldBy("Type 'X' is missing the following properties from type 'Y': a, b, c, d, and 12 more.", 2740).missing).toEqual(["a", "b", "c", "d"]);
  });
  it("shows parameters and results as nested, and leaves other paths alone", () => {
    expect(readable("onChange(event).id")).toBe("onChange › event.id");
    expect(readable("load().a[0].b")).toBe("load › return value.a[0].b");
    expect(readable("(cb)(v).a")).toBe("cb › v.a");
    expect(readable("on(__0).id")).toBe("on › parameter 1.id");
    for (const p of ['meta["a.b(c)"].d', "items[].price", "control<T>.email", "[0]"]) expect(readable(p)).toBe(p);
    expect(functionOf("form.on(e).x")).toBe("form.on");
    expect(functionOf('m["f(x)"].y')).toBeUndefined();
    expect(splitLabel("a › b.c")).toEqual(["a › b.", "c"]);
    expect(splitLabel('m["a.b"]')).toEqual(["", 'm["a.b"]']);
  });
});
