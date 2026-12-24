/**
 * Every edge case the extension is validated against lives in test/fixtures/, often in synthetic types. This pins two things for each file: the errors
 * TypeScript itself reports (so a fixture cannot quietly stop being one) and what TypeTangle makes of them.
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { combined, hoverMarkdown, panelHtml, plainParts, plainTitle, sides, summarize, worthShowing } from "../src/render.ts";
import { formatReport, type Explained } from "../src/explain.ts";
import { Session } from "../src/session.ts";

const dir = path.resolve(import.meta.dirname, "fixtures");
const files = fs.readdirSync(dir).filter((f) => /^\d.*\.tsx?$/.test(f));
const config = ts.parseJsonConfigFileContent(ts.readConfigFile(path.join(dir, "tsconfig.json"), ts.sys.readFile).config, ts.sys, dir);
const program = ts.createProgram(config.fileNames, config.options);
const session = new Session();

/** `14 TS2345` for every error TypeScript reports. */
const native = (file: string) => {
  const sf = program.getSourceFile(path.join(dir, file))!;
  return program.getSemanticDiagnostics(sf).map((d) => `${sf.getLineAndCharacterOfPosition(d.start!).line + 1} TS${d.code}`);
};
const cache = new Map<string, Explained[]>();
const explain = (file: string) => cache.get(file) ?? cache.set(file, session.explain(path.join(dir, file))).get(file)!;
const at = (file: string, line: number) => explain(file).find((e) => e.line === line)!;
const rows = (e: Explained) => combined(e.result.issues).map((i) => `${i.path}: ${plainParts(sides(i).actual)} -> ${plainParts(sides(i).expected)}`);

/** What a card puts to the test, in words that do not depend on how it is laid out. */
function traits(list: Explained[]): Set<string> {
  const out = new Set<string>();
  for (const e of list) {
    out.add(`TS${e.code}`);
    out.add(worthShowing(e) ? "hover" : "panel only");
    if (e.subject) out.add(e.subject.kind);
    if (/argument \d/.test(plainTitle(e.subject?.title ?? []))) out.add("unnamed argument");
    if ((e.sites?.length ?? 1) > 1) out.add("repeated");
    if (e.object?.declared?.inside) out.add("inline object");
    if (e.overloaded) out.add("overload");
    for (const i of combined(e.result.issues)) {
      out.add(i.input ? `${i.kind} (callback)` : i.kind);
      if (i.union) out.add(i.union.members.length === i.union.size ? "whole union" : "part of union");
      if (i.closest) out.add("closest variant");
      if (i.when) out.add("matching variant");
      if (i.lookalikes) out.add("lookalike");
      for (const a of i.alternatives ?? []) out.add(a.basis);
      if (i.kind === "no-property" && !i.alternatives?.length && !i.onMembers) out.add("no lead");
      if (i.path.split(".").length > 1) out.add("nested");
    }
  }
  return out;
}

/** TypeScript's errors, then TypeTangle's cards as `line: heading`. */
const catalogue = Object.fromEntries(files.map((f) => [f, { typescript: native(f), typetangle: explain(f).map((e) => `${(e.sites ?? [{ line: e.line }]).map((s) => s.line).join(",")}: ${plainTitle(summarize(e))}`) }]));

describe("the fixtures", () => {
  it("report the errors and cards in the catalogue", () => {
    expect(catalogue).toMatchSnapshot();
  });

  it.each(files)("%s still has an error, and is in the README", (file) => {
    expect(native(file).length).toBeGreaterThan(0);
    expect(fs.readFileSync(path.join(dir, "README.md"), "utf8")).toContain(`\`${file}\``);
  });

  it("never points outside the repository", () => {
    for (const f of fs.readdirSync(dir).filter((f) => /\.tsx?$/.test(f)))
      for (const m of fs.readFileSync(path.join(dir, f), "utf8").matchAll(/from "([^"]+)"/g)) expect(["zod", "react", "react-hook-form"]).toContain(m[1]!);
  });

  it("render in the hover and the panel, with every union member reachable in the panel", () => {
    for (const f of files) {
      const list = explain(f);
      const html = panelHtml(list.map((explained, index) => ({ explained, codeLine: "", active: false, index })), f)
        .replace(/<wbr>|<\/?span[^>]*>/g, "").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
      for (const e of list) {
        for (const r of e.ranges) expect(hoverMarkdown(e, r.start) ?? "Open comparison").toContain("Open comparison");
        for (const i of e.result.issues) for (const m of [...(i.union?.members ?? []), ...(i.within?.members ?? [])]) expect(html, `${f}:${e.line}`).toContain(m.label);
      }
    }
  });
});

/**
 * The extension was first validated on ten breaking changes in a large React codebase. Each has a stand-in here that
 * keeps what made it hard. The traits are the ones measured on the original.
 */
describe("the original validation cases are covered", () => {
  const cases: [name: string, file: string, lines: number[], traits: string[]][] = [
    ["fontdesc: a string became an object", "18-jsx-content.tsx", [16, 18, 26], ["TS2322", "TS2339", "inline object", "part of union", "same-name", "wrong-type"]],
    ["shortcutName: a union passed where an object is needed", "20-large-union.ts", [20, 25, 28], ["TS2345", "unnamed argument", "whole union", "repeated", "wrong-type", "hover", "panel only"]],
    ["draginput: callback input reshaped", "15-moved-properties.ts", [15, 19], ["TS2339", "TS2353", "inline object", "similar-name", "argument", "missing", "lookalike", "unknown-prop"]],
    ["dragOrigin: coordinates renamed", "15-moved-properties.ts", [29, 37], ["TS2339", "inline object", "no lead", "return", "missing", "nested"]],
    ["resizeOffset: an object became a tuple", "16-tuples-and-objects.ts", [19, 20], ["TS2339", "TS2353", "same-name", "return", "wrong-type", "panel only"]],
    ["lastCoords: coordinates moved into `current`", "15-moved-properties.ts", [29, 33, 36], ["TS2339", "TS2741", "TS2345", "inline object", "same-name", "argument", "return", "missing"]],
    ["measure: result moved into `size`", "21-moved-result.ts", [12, 26, 32, 34], ["TS2339", "TS2345", "TS2322", "TS2739", "repeated", "same-name", "argument", "variable", "return", "missing"]],
    ["appstateTool: a union variant reshaped", "17-closest-variant.ts", [15, 16, 18], ["TS2345", "TS2339", "matching variant", "lookalike", "missing", "unknown-prop", "similar-name", "argument"]],
    ["sceneBounds: a tuple became an object", "16-tuples-and-objects.ts", [8, 15], ["TS2739", "TS2322", "return", "unnamed argument", "missing", "nested"]],
    ["heading: a tuple became a string", "19-not-explained.ts", [7], ["TS2345", "argument", "wrong-type", "panel only"]],
  ];
  it.each(cases)("%s", (_name, file, lines, wanted) => {
    const found = traits(lines.map((l) => at(file, l)));
    expect([...found]).toEqual(expect.arrayContaining(wanted));
  });

  /** Undoing the one change has to clear the file: no error in it is there for another reason. */
  const undone = (file: string, now: string, before: string) => {
    const abs = path.join(dir, file);
    const text = fs.readFileSync(abs, "utf8");
    expect(text.split(now)).toHaveLength(2);
    const scratch = new Session();
    expect(scratch.analyze(abs).errors).toBe(native(file).length);
    scratch.setText(abs, text.replace(now, before));
    return scratch.analyze(abs);
  };

  it("shortcutName stands alone: 51 members, one cause", () => {
    const file = "20-large-union.ts";
    expect(native(file)).toEqual(["20 TS2345", "21 TS2345", "25 TS2345", "28 TS2345", "29 TS2345", "32 TS2554"]);
    expect(undone(file, "{ name, index = 0 }: { name: MenuAction; index?: number }", "name: MenuAction, index = 0")).toEqual({ explained: [], errors: 0 });

    // Counted from the source, not from what TypeTangle says about it.
    const text = fs.readFileSync(path.join(dir, file), "utf8");
    const names = [...text.slice(text.indexOf("type MenuAction"), text.indexOf(";")).matchAll(/"(\w+)"/g)].map((m) => m[1]!);
    expect(new Set(names).size).toBe(51);

    const e = at(file, 20);
    expect(e.sites!.map((s) => s.line)).toEqual([20, 21]);
    expect(e.result.issues).toHaveLength(1);
    expect(e.result.truncated).toBe(false);
    expect(e.result.issues[0]!.union).toMatchObject({ name: "MenuAction", size: 51 });
    expect(e.result.issues[0]!.union!.members.map((m) => m.label).sort()).toEqual(names.map((n) => `"${n}"`).sort());
    expect(rows(e)).toEqual([": MenuAction -> { name: MenuAction; index?: number | undefined; }"]);

    // What the value is called and where that belongs in the hover; every member in the panel, folded, and in the report.
    const hover = hoverMarkdown(e)!;
    expect(hover).toMatch(/^\[`MenuAction`\]\([^)]*\) matches the expected `name` property /);
    expect(names.filter((n) => hover.includes(`"${n}"`))).toEqual([]);
    const html = panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], file);
    for (const n of names) expect(html.slice(html.indexOf("<footer>"))).toContain(`&quot;${n}&quot;`);
    expect(html).not.toMatch(/51 members/); // the name says it; what it stands for is in Details
    const report = formatReport(e);
    expect(names.filter((n) => !report.includes(`"${n}"`))).toEqual([]);

    // The unnamed subset is written out; a single name is a plain difference.
    expect(rows(at(file, 25))[0]).toContain('"zoomIn" | "zoomOut" | "zoomReset" | "zoomToFit" -> ');
    expect(worthShowing(at(file, 28))).toBe(false);
  });

  it("measure stands alone: every use of the result, one cause", () => {
    const file = "21-moved-result.ts";
    expect(native(file)).toEqual(["12 TS2339", "13 TS2339", "14 TS2339", "14 TS2339", "18 TS2339", "20 TS2339", "20 TS2339", "26 TS2345", "32 TS2739", "34 TS2322"]);
    const now = "{ size: { width: Math.max(...lines.map((line) => line.length)) * 8, height: lines.length * lineHeight } }";
    expect(undone(file, now, now.replace("{ size: ", "").replace(/ \}$/, ""))).toEqual({ explained: [], errors: 0 });

    expect(explain(file)).toHaveLength(4);
    const read = at(file, 12);
    expect(read.sites!.map((s) => s.line)).toEqual([12, 13, 14, 18, 20]);
    expect(read.result.issues.map((i) => [i.path, i.alternatives?.map((a) => `${a.basis} ${a.path}`)])).toEqual([
      ["width", ["same-name size.width"]],
      ["height", ["same-name size.height"]],
    ]);
    const lost = ["width: missing -> number", "height: missing -> number"];
    expect(rows(at(file, 26))).toEqual(lost);
    // `size` comes in through a spread, which TypeScript accepts: it is where the two went, not a third mismatch.
    expect(rows(at(file, 32))).toEqual(lost);
    for (const l of [26, 32, 34]) expect(at(file, l).result.issues.map((i) => i.alternatives?.[0]?.path)).toEqual(["size.width", "size.height"]);
    expect(rows(at(file, 34))).toEqual(rows(at(file, 32)));
    expect([26, 32, 34].map((l) => plainTitle(summarize(at(file, l))))).toEqual(["Argument metrics of offsetsFor · 2 mismatches", "fit return value · 2 mismatches", "fitted: FontFit · 2 mismatches"]);
  });

  it("leaves alone the errors that are not about two types", () => {
    const quiet = ["TS2362", "TS2363", "TS2365", "TS2367", "TS2352", "TS2554"];
    expect(native("19-not-explained.ts").map((x) => x.split(" ")[1])).toEqual(expect.arrayContaining(quiet));
    expect(explain("19-not-explained.ts").map((e) => `TS${e.code}`)).toEqual(["TS2345", "TS2769"]);
    expect(native("16-tuples-and-objects.ts")).toContain("24 TS2488");
    expect(at("16-tuples-and-objects.ts", 24)).toBeUndefined();
  });
});

describe("what the fixtures are there to pin", () => {
  it("compares with the variant the value's own tag names", () => {
    expect(rows(at("17-closest-variant.ts", 15))).toEqual(["custom: missing -> { name: string; }"]);
  });
  it("shows the whole type when only one member of a union is wrong", () => {
    const e = at("17-closest-variant.ts", 22);
    expect(rows(e)[0]).toBe('status: "open" | "paid" | "refunded" -> "open" | "paid"');
    // TypeScript names that member under the squiggle, and `total` has a squiggle of its own.
    expect(hoverMarkdown(e)).toMatch(/^1 other issue in `invoice` · /);
  });
  it("reads callbacks from the side of the person who wrote them", () => {
    expect(rows(at("13-callbacks.ts", 10))).toEqual([
      "onRoleChanged(): void -> Promise<void>",
      "onRoleChanged(event).memberId: accepts number -> must accept string",
      "onRoleChanged(event).changes: requires Record<string, boolean> -> not passed in",
      "onRemoved(memberId): accepts only string -> must also accept undefined",
    ]);
    expect(rows(at("13-callbacks.ts", 20))).toEqual(["schedule(run)(attempt).count: string -> number"].map((r) => r.replace("schedule", "")));
  });
  it("points a callback parameter at the reader's callback, and Expected at the declaration", () => {
    const file = path.join(dir, "13-callbacks.ts");
    const text = fs.readFileSync(file, "utf8");
    const i = at("13-callbacks.ts", 10).result.issues.find((x) => x.path === "onRemoved(memberId)")!;
    expect(text.slice(i.target!.start).startsWith("memberId: string) =>")).toBe(true);
    expect(text.slice(i.source!.start).startsWith("memberId: string | undefined")).toBe(true);
  });
  it("does not file a wrong return under the name of a variable", () => {
    const html = panelHtml([46, 47].map((l, index) => ({ explained: at("15-moved-properties.ts", l), codeLine: "", active: false, index })), "x.ts");
    expect(html.match(/<h3/g)).toHaveLength(2);
    expect(plainTitle(summarize(at("15-moved-properties.ts", 47)))).toBe("fit return value · 2 mismatches");
  });
  it("gives a line number only for the reader's own code", () => {
    const text = fs.readFileSync(path.join(dir, "16-tuples-and-objects.ts"), "utf8");
    const html = panelHtml([{ explained: at("16-tuples-and-objects.ts", 8), codeLine: "", active: false, index: 0, lineAt: (l: { start: number }) => text.slice(0, l.start).split("\n").length }], "x.ts");
    expect(html).not.toMatch(/class="rl">L4</); // where Bounds is declared
  });
  it("sizes the header row in the same font as the rows, so `ch` columns line up", () => {
    const html = panelHtml([{ explained: at("01-order-api.ts", 26), codeLine: "", active: false, index: 0 }], "x.ts");
    expect(/\.th\{([^}]*)\}/.exec(html)![1]).not.toContain("font");
    expect(html).toContain(".th>span{font-size:11px}");
  });
  it("keeps TypeScript's whole message within reach", () => {
    const e = at("17-closest-variant.ts", 15);
    const html = panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], "x.ts");
    expect(e.native.split("\n").length).toBeGreaterThan(3);
    expect(html).toContain("Property &#39;custom&#39; is missing".replace(/&#39;/g, html.includes("&#39;") ? "&#39;" : "'"));
    expect(html.match(/<summary>Details<\/summary>/g)).toHaveLength(1);
  });
});
