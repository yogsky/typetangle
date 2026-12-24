/**
 * One grammar for every surface: what is marked, what is said in words, what is a link. Each rule here is about meaning the
 * checker supplied; none of it may depend on how a name is spelled or on what a message says.
 */
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import type { Explained } from "../src/explain.ts";
import { combined, hoverMarkdown, panelHtml, sides, worthShowing } from "../src/render.ts";
import { Session } from "../src/session.ts";
import { runCases } from "./helpers.ts";

const session = new Session();
const cache = new Map<string, Explained[]>();
const file = (name: string) => {
  if (!cache.has(name)) cache.set(name, session.explain(path.resolve("test/fixtures", name)));
  return cache.get(name)!;
};
const example = (name: string, line: number) => file(name).find((e) => (e.sites ?? [e]).some((s) => s.line === line))!;
const only = (source: string) => {
  const list = runCases({ one: source }).one!;
  expect(list).toHaveLength(1);
  return list[0]!;
};
const page = (...list: Explained[]) => panelHtml(list.map((explained, index) => ({ explained, codeLine: "", active: false, index })), "x.ts").replace(/<style>[\s\S]*?<\/style>/, "");
const text = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>|<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
/** The members marked as not fitting, in the panel and in the hover. */
const marked = (e: Explained) => [...page(e).matchAll(/<span class="bad"[^>]*>([\s\S]*?)<span class="sr"> \((?:incompatible|not accepted)\)<\/span><\/span>/g)].map((m) => text(m[1]!));
const markedInHover = (e: Explained) => [...(hoverMarkdown(e) ?? "").matchAll(/<strong>(.*?)<\/strong>/g)].map((m) => m[1]!.replace(/&#(\d+);/g, (_m, c) => String.fromCharCode(+c)));
/** Every link in the panel: what it says, and the source it leads to. */
const links = (e: Explained) => {
  const html = page(e);
  return [...html.matchAll(/<span role="link"[^>]*data-file="([^"]*)" data-start="(\d+)"[^>]*>/g)].map((m) => {
    let depth = 1;
    let end = m.index + m[0].length;
    for (const t of html.slice(end).matchAll(/<(\/?)span\b/g)) if ((depth += t[1] ? -1 : 1) === 0) { end += t.index; break; }
    return { file: m[1]!, start: +m[2]!, said: text(html.slice(m.index + m[0].length, end)) };
  });
};
const at = (l: { file: string; start: number }, source?: string) => (source ?? ts.sys.readFile(l.file)!).slice(l.start);

describe("members that do not fit are marked where they stand", () => {
  it.each([
    ["01-order-api.ts", 26, ['"refunded"', "undefined", "undefined"]],
    ["09-union-mismatch.ts", 25, ["number", '"small"', '"large"']],
    ["18-jsx-content.tsx", 26, ["string"]],
    ["17-closest-variant.ts", 22, ['"refunded"']],
  ])("%s:%i", (name, line, wanted) => {
    expect(marked(example(name, line))).toEqual(wanted);
    // and nothing says it a second time
    expect(text(page(example(name, line)))).not.toMatch(/members? incompatible|is incompatible/);
  });
  it("the same ones in the hover", () => {
    expect(markedInHover(example("09-union-mismatch.ts", 25))).toEqual(["number", '"small"', '"large"']);
  });
  it("goes by what can be assigned, not by whether the text occurs on the other side", () => {
    // "b" is not in the text of the expected type, but fits it; 1 is not either, and does not.
    const e = only("declare const s: { v: 'a' | 'b' | 1 }; const t: { v: string } = s;");
    expect(marked(e)).toEqual(["1"]);
    // Here \"a\" is in the text of the expected type, inside an object: it does not fit.
    expect(marked(only("declare const s: { v: 'a' | { k: 'a' } }; const t: { v: { k: 'a' } } = s;"))).toEqual(['"a"']);
  });
  it("marks nothing when all of it fails: the type as such is what is wrong", () => {
    const e = only("declare const s: { v: 'a' | 'b' }; const t: { v: number } = s;");
    expect(marked(e)).toEqual([]);
    expect(text(page(e))).not.toMatch(/\d of \d|all \d/);
  });
  it("marks the half of boolean that fails, and boolean whole when both do", () => {
    expect(marked(only("declare const s: { v: boolean }; const t: { v: true } = s;"))).toEqual(["false"]);
    expect(marked(only("declare const s: { v: boolean | 'a' }; const t: { v: string } = s;"))).toEqual(["boolean"]);
  });
  it("marks null and undefined beside another member that fails, in one row", () => {
    const e = only("declare const s: { v: 'a' | 1 | undefined }; const t: { v: number } = s;");
    expect(combined(e.result.issues)).toHaveLength(1);
    expect(marked(e)).toEqual(['"a"', "undefined"]);
  });
  it("only the member this row is about, when another one fails for a reason of its own", () => {
    const e = only("declare const s: { v: 'a' | { k: string } }; const t: { v: { k: number } } = s;");
    expect(marked(e)).toEqual(['"a"']);
    expect(e.result.issues.map((i) => i.path).sort()).toEqual(["v", "v.k"]);
  });
  it("on the accepting side when the value comes in", () => {
    const e = only("declare const f: (x: string) => void; const u: { on: (x: 'a' | 1) => void } = { on: f };");
    expect(marked(e)).toEqual(["1"]);
    expect(page(e)).toContain('title="Not accepted here"');
  });

  const names = (n: number, p = "m") => Array.from({ length: n }, (_, i) => `"${p}${i}"`).join(" | ");
  it("writes out a short named union beside its name, so there is something to mark", () => {
    const e = only('type Role = "admin" | "user" | "root"; declare const s: { r: Role }; const t: { r: "admin" | "user" } = s;');
    expect(marked(e)).toEqual(['"root"']);
    expect(text(page(e))).toContain('Role = "admin" | "user" | "root"');
  });
  it("says it in words when a name stands for too many to write out", () => {
    const e = only(`type Many = ${names(40)} | 7; declare const s: { r: Many }; const t: { r: string } = s;`);
    expect(marked(e)).toEqual([]);
    expect(text(page(e))).toMatch(/Many\s*7 is incompatible/);
    expect(hoverMarkdown(e)).toContain("7 is incompatible");
  });
  it("says it in words when a name inside the union hides which", () => {
    const e = only('type Role = "a" | 1; declare const s: { r: Role | undefined }; const t: { r: string } = s;');
    expect(text(page(e))).toContain("1 is incompatible");
  });
  it("keeps the members that fail when a long union is cut, and counts the rest", () => {
    const e = only(`declare const s: { r: ${names(40)} | 7 }; const t: { r: string } = s;`);
    expect(marked(e)).toEqual(["7"]);
    expect(text(page(e))).toMatch(/…\(\+\d+\)/);
    for (let i = 0; i < 40; i++) expect(page(e)).toContain(`&quot;m${i}&quot;`); // still all there, behind the control
  });
});

describe("a union that fails as a whole", () => {
  it("is its name, which leads to it, with every member in Details", () => {
    const e = example("09-union-mismatch.ts", 13);
    const html = page(e);
    // The text only: attributes hold file paths, which can contain anything.
    expect(html.split("<footer>")[0]!.replace(/<[^>]*>/g, "")).not.toMatch(/sendBackward|27/);
    expect(html.split("<footer>")[1]).toContain("sendBackward");
    expect(at(links(e).find((l) => l.said === "ShortcutName")!)).toMatch(/^ShortcutName =/);
  });
});

describe("conditions", () => {
  it("have one wording everywhere", () => {
    for (const name of ts.sys.readDirectory(path.resolve("test/fixtures"), [".ts", ".tsx"], undefined, ["*"])) {
      for (const e of session.explain(name)) {
        const said = [text(page(e)).split("Details")[0]!, ...e.ranges.map((r) => hoverMarkdown(e, r.start) ?? "")].join("\n");
        expect(said).not.toMatch(/matching variant|when \w+(?::| is|\s+")|closest match|not verified/i);
        expect(said).not.toMatch(/^Also\b/m);
      }
    }
    expect(text(page(example("09-union-mismatch.ts", 21)))).toMatch(/When status === "ok" \|\| status === "cached"[\s\S]*When status === "legacy"/);
  });
  it("name every tag it takes to leave one variant", () => {
    const e = only("declare const s: { a: 1; b: 1; v: 'x' }; const t: { a: 1; b: 1; v: 0 } | { a: 1; b: 2; v: 0 } | { a: 2; b: 1; v: 0 } = s;");
    expect(text(page(e))).toMatch(/When (?:a === 1 && b === 1|b === 1 && a === 1)/);
  });
  it("say where the tag is when it is further up than the row", () => {
    const e = only("declare const s: { r: { k: 'a'; in: { v: 'x' } } | { k: 'b'; in: { v: 1 } } }; const t: { r: { in: { v: number } } } = s;");
    expect(text(page(e))).toContain('When r.k === "a"');
  });
  it("are never claimed for an optional tag or an overlapping one", () => {
    for (const s of ["{ k?: 'a'; id: string } | { k: 'b'; id: number }", "{ k: 'a' | 'b'; id: string } | { k: 'b'; id: number }"]) expect(text(page(only(`declare const s: ${s}; const t: { id: number } = s;`)))).not.toContain("When");
  });
});

describe("suggestions", () => {
  it("never asks 'did you mean' for a name whose type would not fit either", () => {
    const e = example("11-repeats-and-returns.ts", 25);
    for (const out of [text(page(e)), hoverMarkdown(e)!]) {
      expect(out).toMatch(/Similar property: .*customType.* · incompatible type/);
      expect(out).not.toMatch(/did you mean/i);
    }
  });
  it("heads a column with one kind of lead only, and says the kind in the rows when they differ", () => {
    const head = (e: Explained) => /<span>Property<\/span><span>([^<]*)/.exec(page(e))![1];
    expect(head(example("10-missing-property.ts", 14))).toBe("Did you mean?");
    expect(head(example("10-missing-property.ts", 21))).toBe("Exists at");
    const mixed = only("declare const v: { at: { x: number }; change: { total: number } }; [v.x, v.totalChange];");
    expect(head(mixed)).toBe("Where to look");
    expect(text(page(mixed))).toMatch(/Exists at at\.x[\s\S]*Did you mean change\.total\?/);
  });
  it("keeps the ?. of a place that may be absent, at any depth", () => {
    const e = only("declare const v: { a?: { b: { x: number } }; c: null | { x: number } }; v.x;");
    expect(e.result.issues[0]!.alternatives!.map((a) => a.path)).toEqual(["c?.x", "a?.b.x"]);
  });
  it("gives the type of a candidate only when it tells two apart", () => {
    const say = (y: string) => text(page(only(`declare const v: { a: { x: number }; b: { x: ${y} } }; v.x;`))).split("Details")[0]!;
    expect(say("number")).toContain("Exists at a.x or b.x");
    expect(say("string")).toMatch(/Exists at a\.x number or b\.x string/);
  });
  it("keeps the whole shapes in Details when a condition replaces them", () => {
    const [body, details] = page(example("10-missing-property.ts", 27)).split("<footer>");
    expect(text(body!)).toMatch(/Exists when ok === true/);
    expect(body).not.toContain("error:");
    expect(text(details!)).toContain("{ ok: false; error: Error; }");
  });
  it("names the declaration once: in the title when that leads there, else under it", () => {
    expect(page(example("10-missing-property.ts", 14))).not.toContain("declared in");
    expect(page(example("10-missing-property.ts", 21))).toContain("declared in");
    expect(page(example("15-moved-properties.ts", 37))).not.toMatch(/<details class="has"[^>]* open/);
  });
});

describe("everything that names code leads to it", () => {
  const goes = (name: string, line: number, said: string) => {
    const l = links(example(name, line)).find((x) => x.said === said);
    expect(l, `${said} is a link`).toBeDefined();
    return at(l!);
  };
  it("a group's path, to the property itself", () => {
    expect(goes("04-action-union.ts", 19, "payload.patch")).toMatch(/^patch: \{ name: 1/);
    expect(goes("14-deep-and-long.ts", 25, "workspace.editor.formatting")).toMatch(/^formatting: \{/);
    expect(goes("01-order-api.ts", 26, "items[]")).toMatch(/^items: /);
    expect(goes("13-callbacks.ts", 10, "onRoleChanged")).toMatch(/^onRoleChanged/);
    expect(goes("05-form-control.tsx", 15, "control<TFieldValues>")).toMatch(/^control/);
  });
  it("a card's subject, to its declaration", () => {
    expect(goes("11-repeats-and-returns.ts", 7, "sceneBounds")).toMatch(/^sceneBounds/);
    expect(goes("09-union-mismatch.ts", 13, "getShortcut")).toMatch(/^getShortcut\(options/);
    expect(goes("09-union-mismatch.ts", 13, "options")).toMatch(/^options: \{/);
    expect(goes("03-react-props.tsx", 8, "<Button>")).toMatch(/^Button/);
    expect(goes("14-deep-and-long.ts", 25, "settings")).toMatch(/^settings: Settings/);
  });
  it("a named type wherever it stands, with the rest of the type leading to the property", () => {
    expect(goes("07-long-text.ts", 50, "Permission")).toMatch(/^Permission =/);
    const source = "type lower = 1 | 2; declare const s: { a: string }; const t: { a: { n: lower } } = s;";
    const e = only(source);
    const [property, type] = ["{ n: ", "lower"].map((said) => links(e).find((l) => l.said === said)!.start);
    expect(property! - type!).toBe(source.indexOf("a: { n: lower") - source.indexOf("lower ="));
  });
  it("is styled as a type by what the checker says, never by a capital letter", () => {
    const e = only("type lower = 1 | 2; declare const s: { a: { Order: lower }; d: Date }; const t: { a: { Order: string }; d: string } = s;");
    const html = page(e);
    expect(html).toContain('<span class="t-type">lower</span>');
    expect(html).toContain('<span class="t-type">Date</span>'); // the library's: a type, but nowhere to go
    expect(html).not.toContain('<span class="t-type">Order</span>');
    expect(links(e).some((l) => l.said === "Date")).toBe(false);
  });
  it("has no link where one name stands for two types", () => {
    const e = only("namespace A { export interface X { a: 1 } } namespace B { export interface X { b: 1 } } declare const s: { v: Map<A.X, B.X> }; const t: { v: string } = s;");
    expect(page(e)).toContain('<span class="t-type">X</span>');
    expect(links(e).filter((l) => l.said === "X")).toEqual([]);
  });
  it("can be reached with the keyboard, and folding a group is a thing of its own", () => {
    const html = page(example("14-deep-and-long.ts", 25));
    expect(html).not.toMatch(/<span role="link"(?![^>]*tabindex="0")/);
    expect(html).toMatch(/<summary class="gh"[^>]*><span class="name"><span role="link"/);
  });
});

describe("other issues", () => {
  const other = (source: string) => {
    const e = only(source);
    return e.ranges.map((r) => hoverMarkdown(e, r.start)?.replace(/ · \[.*/, ""));
  };
  it("counts the rest of this comparison only, without the one under the cursor", () => {
    expect(other("const t: { a: number; b: number; c: number } = { a: '1', b: '2', c: '3' };")).toEqual(Array(3).fill("2 other issues in `t`"));
    expect(other("const t: { a: number; b: number } = { a: '1', b: '2' };")).toEqual(Array(2).fill("1 other issue in `t`"));
  });
  it("never counts another value's", () => {
    const list = runCases({ two: "const t: { a: number } = { a: '1' };\nconst u: { b: number; c: number } = { b: '1', c: '2' };" }).two!;
    expect(list.map((e) => hoverMarkdown(e)?.replace(/ · \[.*/, ""))).toEqual([undefined, "1 other issue in `u`"]);
  });
  it("opens the comparison it is about", () => {
    const e = example("06-big-config.ts", 17);
    const [, args] = /command:typetangle\.showPanel\?([^\s")]+)/.exec(hoverMarkdown(e)!)!;
    expect(JSON.parse(decodeURIComponent(args!))).toEqual([e.fileName, e.start]);
  });
  it("says whose they are when it is a return value or an argument", () => {
    expect(other("const f = (): { a: number; b: number } => { return { a: '1', b: '2' }; };")[0]).toBe("1 other issue in the return value of `f`");
    expect(other("declare function g(opts: { a: number; b: number }): void; g({ a: '1', b: '2' });")[0]).toBe("1 other issue in `opts`");
  });
  it("leaves the error in the panel, and the Quick Fix with it, when there is no hover", () => {
    const e = example("12-function-arguments.ts", 26);
    expect(hoverMarkdown(e)).toBeUndefined();
    expect(page(e)).toContain("amount");
    expect(worthShowing(example("11-repeats-and-returns.ts", 7))).toBe(true);
  });
});

describe("the columns", () => {
  const vars = (h: string) => Object.fromEntries([...h.matchAll(/--(n|a|e|w):(\d+)/g)].map((m) => [m[1]!, +m[2]!]));
  it("are the same for every card, wider for long content, and bounded both ways", () => {
    const short = page(...file("11-repeats-and-returns.ts"));
    const long = page(...file("07-long-text.ts"), ...file("11-repeats-and-returns.ts"));
    expect(long.match(/--n:/g)).toHaveLength(1);
    expect(vars(long).n).toBeGreaterThan(vars(short).n!);
    expect(vars(short).w).toBeLessThan(900);
    expect(vars(page(only(`declare const s: { ${"veryLongName".repeat(30)}: string }; const t: { ${"veryLongName".repeat(30)}: number } = s;`))).w).toBeLessThan(1500);
  });
  it("give a long path in full, breaking at its dots and between words", () => {
    const html = page(example("07-long-text.ts", 50));
    expect(text(html)).toContain("defaultNotificationDeliveryPreferences.emailDigestFrequencyInHours");
    expect(html).toContain("email<wbr>Digest<wbr>Frequency");
    expect(html).toContain("&quot;organization<wbr>.billing");
  });
});

it("a finding carries names, not the compiler's types", () => {
  for (const i of example("09-union-mismatch.ts", 13).result.issues) {
    expect(i.types).toBeUndefined();
    expect(sides(i).actual[0]).toMatchObject({ code: "ShortcutName", names: { ShortcutName: { file: expect.stringContaining("09-union") } } });
  }
});
