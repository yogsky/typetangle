import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { SCENARIOS, schedule, scoreSheet, withoutComments, type Scenario } from "../scripts/usability.ts";

const dir = path.resolve(import.meta.dirname, "fixtures");
const source = (s: Scenario) => fs.readFileSync(path.join(dir, s.file), "utf8");

/** TypeScript alone, on edited text: TypeTangle is what the test is about, so it has no say in the answers. */
const { config } = ts.readConfigFile(path.join(dir, "tsconfig.json"), ts.sys.readFile);
const { options } = ts.parseJsonConfigFileContent(config, ts.sys, dir);
const shared = new Map<string, ts.SourceFile | undefined>();
function errors(file: string, text: string): string[] {
  const abs = path.join(dir, file);
  const host = ts.createCompilerHost(options);
  const read = host.getSourceFile.bind(host);
  host.getSourceFile = (f, ...rest) => {
    if (f === abs) return ts.createSourceFile(f, text, ts.ScriptTarget.ES2022, true);
    if (!shared.has(f)) shared.set(f, read(f, ...rest));
    return shared.get(f);
  };
  const program = ts.createProgram([abs], options, host);
  const sf = program.getSourceFile(abs)!;
  return program.getSemanticDiagnostics(sf).map((d) => `${sf.getLineAndCharacterOfPosition(d.start!).line + 1}:${d.start} TS${d.code}`);
}
const fixed = (s: Scenario, skip = -1) =>
  s.key.reduce((text, { fix }, k) => {
    if (k === skip) return text;
    expect(text.split(fix[0]).length, `${s.id}: ${fix[0]}`).toBeGreaterThan(1);
    return text.replace(fix[0], fix[1]);
  }, source(s));
const onLine = (s: Scenario, text: string) => errors(s.file, text).filter((e) => parseInt(e) >= s.line && parseInt(e) <= (s.to ?? s.line));

describe("usability test material", () => {
  it.each(SCENARIOS)("$id: comments go, errors and positions stay", (s) => {
    const bare = withoutComments(source(s), s.file);
    expect(bare).toHaveLength(source(s).length);
    expect(bare).not.toMatch(/\/\/|\/\*/);
    expect(errors(s.file, bare)).toEqual(errors(s.file, source(s)));
    expect(onLine(s, bare).length).toBeGreaterThan(0);
  });

  it.each(SCENARIOS)("$id: the answer key is complete, and nothing in it is spare", (s) => {
    expect(onLine(s, fixed(s))).toEqual([]);
    for (const [k, { what }] of s.key.entries()) {
      // The `items: tags` edit starts from what the price edit leaves behind, so that one cannot be left out alone.
      if (s.id === "A1" && what === "items: price") continue;
      expect(onLine(s, fixed(s, k)).length, `${s.id} without ${what}`).toBeGreaterThan(0);
    }
  });

  it("gives every person each scenario once, and every scenario each presentation equally often", () => {
    const trials = schedule(8);
    for (let p = 1; p <= 8; p++) expect(new Set(trials.filter((t) => t.participant === p).map((t) => t.scenario.id)).size).toBe(8);
    for (const s of SCENARIOS.filter((x) => x.set !== "practice")) {
      const mine = trials.filter((t) => t.scenario === s);
      for (const presentation of ["TypeScript only", "TypeTangle"]) {
        const seen = mine.filter((t) => t.presentation === presentation);
        expect(seen).toHaveLength(4);
        expect(seen.filter((t) => t.step <= 4)).toHaveLength(2); // as often in the first half as in the second
        expect(seen.reduce((n, t) => n + t.step, 0)).toBe(mine.reduce((n, t) => n + t.step, 0) / 2);
      }
    }
  });

  it("is the key printed in the guide", () => {
    const guide = fs.readFileSync(path.resolve(dir, "../../docs/usability-test.md"), "utf8");
    for (const s of SCENARIOS) expect(guide).toContain(`| ${s.id} | \`${s.file}\` ${s.to ? `${s.line}-${s.to}` : s.line} | ${s.key.map((k) => k.what).join("; ")} | ${s.probe.ask} | ${s.probe.has} | ${s.probe.needs} |`);
  });

  it("writes one row per trial", () => {
    expect(scoreSheet(8).trim().split("\n")).toHaveLength(1 + 8 * 8);
  });
});
