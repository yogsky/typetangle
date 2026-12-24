import { describe, expect, it } from "vitest";
import ts from "typescript";
import { explainAll, virtualProgram } from "../src/explain.ts";

/** Random elements with up to three spreads and attributes, against TypeScript's verdict on the same object, one property at a time. */
const CASES = 600;
const NAMES = ["a", "b", "c", "d"];
const TYPES = ["string", "number", "boolean", "string | null", "{ x: number; y: string }", "{ x: string; y: string }"];

let seed = 20261224;
const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pick = <T,>(from: T[]) => from[Math.floor(random() * from.length)]!;

function build(k: number): string {
  const props = NAMES.map((name) => ({ name, optional: random() < 0.3, type: pick(TYPES) }));
  const typeFor = (name: string, right: number) => (random() < right ? props.find((p) => p.name === name)!.type : pick(TYPES));
  const written = new Set<string>();
  let [decls, jsx, object] = ["", "", ""];
  for (let i = 0, count = 1 + Math.floor(random() * 3); i < count; i++) {
    if (random() < 0.7) {
      const own = NAMES.filter(() => random() < 0.7).map((n) => `${n}${random() < 0.3 ? "?" : ""}: ${typeFor(n, 0.6)}`);
      decls += `declare const s${i}: { ${own.join("; ")} }; `;
      jsx += ` {...s${i}}`;
      object += `...s${i}, `;
    } else {
      const name = pick(NAMES);
      if (written.has(name)) continue;
      written.add(name);
      decls += `declare const v${i}: ${typeFor(name, 0.5)}; `;
      jsx += ` ${name}={v${i}}`;
      object += `${name}: v${i}, `;
    }
  }
  const checks = NAMES.map((n) => `export const ${n}: Pick<P, "${n}"> = all;`).join("\n");
  return `namespace N${k} {\ninterface P { ${props.map((p) => `${p.name}${p.optional ? "?" : ""}: ${p.type}`).join("; ")} }\ndeclare function C(p: P): null;\n${decls}\nconst all = { ${object}};\n${checks}\nexport const x = <C${jsx} />;\n}\n`;
}

describe("props from spreads, against the compiler", () => {
  const cases = Array.from({ length: CASES }, (_, k) => build(k));
  const { program, fileNames } = virtualProgram({ "spread.tsx": cases.join("") });
  const sf = program.getSourceFile(fileNames[0]!)!;
  const LINES = cases[0]!.split("\n").length - 1;
  const where = (pos: number) => {
    const line = sf.getLineAndCharacterOfPosition(pos).line;
    return { k: Math.floor(line / LINES), line: line % LINES };
  };
  const JSX = 5 + NAMES.length;
  const truth = cases.map(() => new Set<string>());
  const rejected = new Set<number>();
  for (const d of program.getSemanticDiagnostics(sf)) {
    // 2783: an attribute a spread always replaces. 2559: nothing in common with a type whose properties are all optional, which is fine here.
    if (d.code === 2783 || d.code === 2559) continue;
    const { k, line } = where(d.start!);
    if (line === JSX) rejected.add(k);
    else if (line >= 5) truth[k]!.add(NAMES[line - 5]!);
  }
  const got = cases.map(() => new Set<string>());
  for (const e of explainAll(program, sf)) {
    const { k, line } = where(e.start);
    if (line === JSX) for (const i of e.result.issues) got[k]!.add(i.path[0]!);
  }

  it("covers both elements that fit and elements that do not", () => {
    expect(rejected.size).toBeGreaterThan(CASES / 4);
    expect(CASES - rejected.size).toBeGreaterThan(CASES / 50);
  });
  it("names exactly the props TypeScript would reject, and nothing on an element it accepts", () => {
    const wrong = cases.flatMap((source, k) => {
      const want = rejected.has(k) ? [...truth[k]!].sort().join() : "";
      const have = [...got[k]!].sort().join();
      return want === have ? [] : [`want ${want}, got ${have}\n${source}`];
    });
    expect(wrong.slice(0, 3)).toEqual([]);
  });
});
