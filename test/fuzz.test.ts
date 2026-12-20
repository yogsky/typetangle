import { writeFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { runCases, keys } from "./helpers.ts";
import type { Explained } from "../src/explain.ts";

// Mutation fuzz: build a big random target type, copy it, corrupt k random properties in the copy,
// and require the diff to report exactly those k problems (right path, right kind) and nothing else.

type Spec =
  | { k: "prim"; t: "string" | "number" | "boolean" }
  | { k: "lit"; values: string[] }
  | { k: "obj"; props: { name: string; optional: boolean; spec: Spec }[] }
  | { k: "arr"; el: Spec };

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PRIMS = ["string", "number", "boolean"] as const;
let counter = 0;

function gen(rand: () => number, depth: number): Spec {
  const r = rand();
  if (depth <= 0 || r < 0.45) {
    return rand() < 0.2
      ? { k: "lit", values: ["a", "b", "c"].slice(0, 2 + Math.floor(rand() * 2)) }
      : { k: "prim", t: PRIMS[Math.floor(rand() * 3)]! };
  }
  if (r < 0.65) return { k: "arr", el: gen(rand, depth - 1) };
  return genObj(rand, depth);
}

function genObj(rand: () => number, depth: number): Spec {
  const n = 2 + Math.floor(rand() * 5);
  const props = Array.from({ length: n }, (_, i) => ({
    name: `f${counter++}`,
    // first prop is always required so the object is never a "weak type"
    optional: i > 0 && rand() < 0.15,
    spec: gen(rand, depth - 1),
  }));
  return { k: "obj", props };
}

type Mutation = "delete" | "retype" | "nullable";
interface Site {
  key: string; // path as the diff prints it
  mutations: Mutation[];
}

/** All places that can be corrupted, with the mutations that are guaranteed to produce a real issue. */
function sites(spec: Spec, path = "", out: Site[] = []): Site[] {
  if (spec.k === "obj") {
    for (const p of spec.props) {
      const key = path ? `${path}.${p.name}` : p.name;
      const m: Mutation[] = ["retype"];
      if (!p.optional) m.push("delete", "nullable");
      out.push({ key, mutations: m });
      sites(p.spec, key, out);
    }
  } else if (spec.k === "arr") {
    if (spec.el.k === "prim" || spec.el.k === "lit") out.push({ key: `${path}[]`, mutations: ["retype"] });
    sites(spec.el, `${path}[]`, out);
  }
  return out;
}

const related = (a: string, b: string) => a === b || a.startsWith(b + ".") || a.startsWith(b + "[") || b.startsWith(a + ".") || b.startsWith(a + "[");

function render(spec: Spec, path: string, muts: Map<string, Mutation>): string {
  switch (spec.k) {
    case "prim":
      return muts.get(path) === "retype" ? PRIMS[(PRIMS.indexOf(spec.t) + 1) % 3]! : spec.t;
    case "lit":
      return muts.get(path) === "retype" ? `"zz"` : spec.values.map((v) => `"${v}"`).join(" | ");
    case "arr": {
      const elPath = `${path}[]`;
      return `Array<${render(spec.el, elPath, muts)}>`;
    }
    case "obj": {
      const parts: string[] = [];
      for (const p of spec.props) {
        const key = path ? `${path}.${p.name}` : p.name;
        const m = muts.get(key);
        if (m === "delete") continue;
        let type = m === "retype" && (p.spec.k === "obj" || p.spec.k === "arr") ? "string" : render(p.spec, key, muts);
        if (m === "nullable") type = `(${type}) | undefined`;
        parts.push(`${p.name}${p.optional ? "?" : ""}: ${type}`);
      }
      return `{ ${parts.join("; ")} }`;
    }
  }
}

const EXPECTED_KIND: Record<Mutation, string> = { delete: "missing", retype: "wrong-type", nullable: "maybe-undefined" };

interface Case {
  name: string;
  expected: string[];
  size: number;
}

function buildCases(count: number, seed: number) {
  const rand = rng(seed);
  const cases: Record<string, string> = {};
  const meta: Case[] = [];
  for (let c = 0; c < count; c++) {
    const target = genObj(rand, 4);
    const all = sites(target);
    // choose k unrelated sites
    const k = 1 + Math.floor(rand() * 8);
    const chosen: { site: Site; m: Mutation }[] = [];
    const pool = [...all].sort(() => rand() - 0.5);
    for (const s of pool) {
      if (chosen.length >= k) break;
      if (chosen.some((x) => related(x.site.key, s.key))) continue;
      chosen.push({ site: s, m: s.mutations[Math.floor(rand() * s.mutations.length)]! });
    }
    const muts = new Map(chosen.map((x) => [x.site.key, x.m]));
    const name = `c${c}`;
    cases[name] = `declare const s: ${render(target, "", muts)};\nconst t: ${render(target, "", new Map())} = s;`;
    meta.push({
      name,
      size: all.length,
      expected: chosen.map((x) => `${x.site.key}|${EXPECTED_KIND[x.m]}`).sort(),
    });
  }
  return { cases, meta };
}

const COUNT = 400;
const { cases, meta } = buildCases(COUNT, 20260619);
const results = runCases(cases, "fuzz.ts");

const stats = { exact: 0, falseNeg: 0, falsePos: 0, nativeLines: 0, ourLines: 0, nativeSeesAll: 0, totalProblems: 0, nativeNamed: 0 };
const failures: string[] = [];

describe(`mutation fuzz (${COUNT} random types)`, () => {
  it("reports exactly the corrupted properties: no misses, no false alarms", () => {
    for (const m of meta) {
      const found = results[m.name]!;
      const got = found.length === 1 ? keys(found[0]!) : ["<!> " + found.length + " diagnostics"];
      const exp = m.expected;
      const missing = exp.filter((x) => !got.includes(x));
      const extra = got.filter((x) => !exp.includes(x));
      stats.totalProblems += exp.length;
      if (!missing.length && !extra.length) stats.exact++;
      stats.falseNeg += missing.length;
      stats.falsePos += extra.length;
      if (found.length === 1) {
        const e = found[0]!;
        stats.nativeLines += e.native.split("\n").length;
        stats.ourLines += e.result.issues.length + 1;
        // How many of the real problems does TypeScript's *explanation* (everything after the first line,
        // which just prints both whole types) actually point at? It only ever follows one path down.
        const chainLines = e.native.split("\n").slice(1);
        const chain = chainLines.join("\n");
        // "is missing the following properties from type 'X': a, b, c" lists names without quotes.
        const listed = new Set(
          chainLines
            .filter((l) => l.includes("missing the following properties"))
            .flatMap((l) => l.slice(l.lastIndexOf("': ") + 3).replace(/,? and \d+ more\.?$/, "").split(", ")),
        );
        stats.nativeNamed += exp.filter((x) => {
          const leaf = x.split("|")[0]!.split(/[.\[]/).filter((seg) => seg && seg !== "]").pop()!;
          return chain.includes(`'${leaf}'`) || listed.has(leaf);
        }).length;
      }
      if (missing.length || extra.length) failures.push(`${m.name}: missing=${JSON.stringify(missing)} extra=${JSON.stringify(extra)}\n${cases[m.name]}`);
    }
    if (failures.length) console.log(failures.slice(0, 3).join("\n---\n"));
    expect(stats.falseNeg).toBe(0);
    expect(stats.falsePos).toBe(0);
    expect(stats.exact).toBe(COUNT);
  });
});

afterAll(() => {
  const avgSize = meta.reduce((a, m) => a + m.size, 0) / meta.length;
  const summary =
    `\nFUZZ SUMMARY  cases=${COUNT} avgPropsPerType=${avgSize.toFixed(0)} exact=${stats.exact} falseNeg=${stats.falseNeg} falsePos=${stats.falsePos}` +
      `\n  injected problems=${stats.totalProblems}  pointed at by TS's explanation chain=${stats.nativeNamed} (${((100 * stats.nativeNamed) / stats.totalProblems).toFixed(0)}%)` +
      `\n  lines: TS native=${stats.nativeLines}  TypeTangle=${stats.ourLines}\n`;
  console.log(summary);
  writeFileSync("/tmp/fuzz-summary.txt", summary);
});
