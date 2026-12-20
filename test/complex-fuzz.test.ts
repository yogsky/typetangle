import { writeFileSync } from "node:fs";
import { afterAll, describe, expect, it } from "vitest";
import { virtualProgram, explainAll, type Explained } from "../src/explain.ts";
import { keys } from "./helpers.ts";

// Complex-type fuzz. Same idea as fuzz.test.ts (corrupt k properties, demand exactly k issues), but the TARGET
// type is wrapped in type-level machinery that resolves to the same shape: mapped types, key remapping,
// conditional types, Pick/Omit intersections, Readonly, generic aliases, indexed access, decoy union members.
// That is the kind of structure that makes real error messages unreadable.

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Spec =
  | { k: "prim"; t: "string" | "number" | "boolean" }
  | { k: "lit"; values: string[] }
  | { k: "obj"; props: { name: string; optional: boolean; spec: Spec }[] }
  | { k: "arr"; el: Spec };

const PRIMS = ["string", "number", "boolean"] as const;
let counter = 0;

function gen(rand: () => number, depth: number): Spec {
  const r = rand();
  if (depth <= 0 || r < 0.4) {
    return rand() < 0.2
      ? { k: "lit", values: ["a", "b", "c"].slice(0, 2 + Math.floor(rand() * 2)) }
      : { k: "prim", t: PRIMS[Math.floor(rand() * 3)]! };
  }
  if (r < 0.58) return { k: "arr", el: gen(rand, depth - 1) };
  return genObj(rand, depth);
}

function genObj(rand: () => number, depth: number): Spec {
  const n = 2 + Math.floor(rand() * 5);
  return {
    k: "obj",
    props: Array.from({ length: n }, (_, i) => ({
      name: `f${counter++}`,
      optional: i > 0 && rand() < 0.15,
      spec: gen(rand, depth - 1),
    })),
  };
}

type Mutation = "delete" | "retype" | "nullable";
interface Site {
  key: string;
  mutations: Mutation[];
}

function sites(spec: Spec, path = "", out: Site[] = []): Site[] {
  if (spec.k === "obj") {
    for (const p of spec.props) {
      const key = path ? `${path}.${p.name}` : p.name;
      out.push({ key, mutations: p.optional ? ["retype"] : ["retype", "delete", "nullable"] });
      sites(p.spec, key, out);
    }
  } else if (spec.k === "arr") {
    if (spec.el.k === "prim" || spec.el.k === "lit") out.push({ key: `${path}[]`, mutations: ["retype"] });
    sites(spec.el, `${path}[]`, out);
  }
  return out;
}

const related = (a: string, b: string) =>
  a === b || a.startsWith(b + ".") || a.startsWith(b + "[") || b.startsWith(a + ".") || b.startsWith(a + "[");

/** The corrupted copy: always plain object literals, so only the target carries the machinery. */
function renderSource(spec: Spec, path: string, muts: Map<string, Mutation>): string {
  switch (spec.k) {
    case "prim":
      return muts.get(path) === "retype" ? PRIMS[(PRIMS.indexOf(spec.t) + 1) % 3]! : spec.t;
    case "lit":
      return muts.get(path) === "retype" ? `"zz"` : spec.values.map((v) => `"${v}"`).join(" | ");
    case "arr":
      return `Array<${renderSource(spec.el, `${path}[]`, muts)}>`;
    case "obj": {
      const parts: string[] = [];
      for (const p of spec.props) {
        const key = path ? `${path}.${p.name}` : p.name;
        const m = muts.get(key);
        if (m === "delete") continue;
        let type = m === "retype" && (p.spec.k === "obj" || p.spec.k === "arr") ? "string" : renderSource(p.spec, key, muts);
        if (m === "nullable") type = `(${type}) | undefined`;
        parts.push(`${p.name}${p.optional ? "?" : ""}: ${type}`);
      }
      return `{ ${parts.join("; ")} }`;
    }
  }
}

const WRAPPERS = ["plain", "simplify", "readonly", "id", "boxed", "remap", "split", "partition", "decoy", "nestedAlias"] as const;
const usedWrappers: Record<string, number> = {};

interface Ctx {
  rand: () => number;
  aliases: string[];
  complex: boolean;
}

function renderTarget(spec: Spec, ctx: Ctx): string {
  switch (spec.k) {
    case "prim":
      return spec.t;
    case "lit":
      return spec.values.map((v) => `"${v}"`).join(" | ");
    case "arr": {
      const el = renderTarget(spec.el, ctx);
      return ctx.complex && ctx.rand() < 0.3 ? `ReadonlyArray<${el}>` : `Array<${el}>`;
    }
    case "obj": {
      const members = spec.props.map((p) => `${p.name}${p.optional ? "?" : ""}: ${renderTarget(p.spec, ctx)}`);
      const lit = (ms: string[]) => `{ ${ms.join("; ")} }`;
      const whole = lit(members);
      if (!ctx.complex) return whole;
      const w = WRAPPERS[Math.floor(ctx.rand() * WRAPPERS.length)]!;
      usedWrappers[w] = (usedWrappers[w] ?? 0) + 1;
      const alias = () => {
        const name = `A${counter++}`;
        ctx.aliases.push(`type ${name} = ${whole};`);
        return name;
      };
      switch (w) {
        case "plain":
          return whole;
        case "simplify":
          return `Simplify<${whole}>`;
        case "readonly":
          return `Readonly<${whole}>`;
        case "id":
          return `Id<${whole}>`;
        case "boxed":
          return `Box<${whole}>["value"]`;
        case "remap": {
          const a = alias();
          return `{ [K in keyof ${a} as K]: ${a}[K] }`;
        }
        case "split": {
          const mid = Math.max(1, Math.floor(members.length / 2));
          return `${lit(members.slice(0, mid))} & ${lit(members.slice(mid))}`;
        }
        case "partition": {
          const a = alias();
          const half = spec.props
            .slice(0, Math.max(1, Math.floor(spec.props.length / 2)))
            .map((p) => `"${p.name}"`)
            .join(" | ");
          return `Pick<${a}, ${half}> & Omit<${a}, ${half}>`;
        }
        case "decoy":
          return `${whole} | { zz${counter++}: number; yy${counter++}: string }`;
        case "nestedAlias": {
          const a = alias();
          const b = `A${counter++}`;
          ctx.aliases.push(`type ${b}<T> = T extends infer U ? { [K in keyof U]: U[K] } : never;`);
          return `${b}<${a}>`;
        }
      }
    }
  }
}

const EXPECTED_KIND: Record<Mutation, string> = { delete: "missing", retype: "wrong-type", nullable: "maybe-undefined" };

const PRELUDE = `
type Simplify<T> = { [K in keyof T]: T[K] } & {};
type Id<T> = T extends object ? T : never;
type Box<T> = { value: T };
`;

function build(count: number, seed: number) {
  const rand = rng(seed);
  const blocks: string[] = [];
  const meta: { name: string; expected: string[]; size: number }[] = [];
  for (let c = 0; c < count; c++) {
    const target = genObj(rand, 5);
    const all = sites(target);
    const k = 1 + Math.floor(rand() * 8);
    const chosen: { site: Site; m: Mutation }[] = [];
    for (const s of [...all].sort(() => rand() - 0.5)) {
      if (chosen.length >= k) break;
      if (chosen.some((x) => related(x.site.key, s.key))) continue;
      chosen.push({ site: s, m: s.mutations[Math.floor(rand() * s.mutations.length)]! });
    }
    const ctx: Ctx = { rand, aliases: [], complex: true };
    const targetText = renderTarget(target, ctx);
    const sourceText = renderSource(target, "", new Map(chosen.map((x) => [x.site.key, x.m])));
    blocks.push(`${ctx.aliases.join("\n")}\ndeclare const s${c}: ${sourceText};\nconst t${c}: ${targetText} = s${c};`);
    meta.push({
      name: `c${c}`,
      size: all.length,
      expected: chosen.map((x) => `${x.site.key}|${EXPECTED_KIND[x.m]}`).sort(),
    });
  }
  return { blocks, meta };
}

const COUNT = 300;
const { blocks, meta } = build(COUNT, 424242);

// one program for everything; diagnostics are reported on the `const tN` line of their case
const text = PRELUDE + "\n" + blocks.join("\n") + "\n";
const lineOfCase = new Map<number, number>();
text.split("\n").forEach((l, i) => {
  const m = /^const t(\d+):/.exec(l);
  if (m) lineOfCase.set(i + 1, Number(m[1]));
});
const t0 = performance.now();
const { program } = virtualProgram({ "complex.ts": text });
const nativeDiagnostics = program.getSemanticDiagnostics().length;
const t1 = performance.now();
const explained = explainAll(program);
const t2 = performance.now();

const byBlock = new Map<number, Explained[]>();
for (const e of explained) {
  const idx = lineOfCase.get(e.line);
  if (idx !== undefined) byBlock.set(idx, [...(byBlock.get(idx) ?? []), e]);
}

const stats = { exact: 0, falseNeg: 0, falsePos: 0, unexplained: 0, issues: 0, nativeNamed: 0, injected: 0 };
const failures: string[] = [];

describe(`complex-type fuzz (${COUNT} random types wrapped in mapped/conditional/intersection machinery)`, () => {
  it("still reports exactly the corrupted properties", () => {
    meta.forEach((m, i) => {
      const found = byBlock.get(i) ?? [];
      stats.injected += m.expected.length;
      if (found.length !== 1) {
        stats.unexplained++;
        failures.push(`${m.name}: ${found.length} explanations\n${blocks[i]}`);
        return;
      }
      const got = keys(found[0]!);
      const missing = m.expected.filter((x) => !got.includes(x));
      const extra = got.filter((x) => !m.expected.includes(x));
      stats.falseNeg += missing.length;
      stats.falsePos += extra.length;
      stats.issues += got.length;
      if (!missing.length && !extra.length) stats.exact++;
      else failures.push(`${m.name}: missing=${JSON.stringify(missing)} extra=${JSON.stringify(extra)}\n${blocks[i]}`);
      const chain = found[0]!.native.split("\n").slice(1).join("\n");
      stats.nativeNamed += m.expected.filter((x) => {
        const leaf = x.split("|")[0]!.split(/[.\[]/).filter((s) => s && s !== "]").pop()!;
        return chain.includes(`'${leaf}'`);
      }).length;
    });
    if (failures.length) console.log(failures.slice(0, 4).join("\n---\n"));
    expect(stats.unexplained).toBe(0);
    expect(stats.falseNeg).toBe(0);
    expect(stats.falsePos).toBe(0);
    expect(stats.exact).toBe(COUNT);
  });
});

afterAll(() => {
  const avg = meta.reduce((a, m) => a + m.size, 0) / meta.length;
  const summary =
    `\nCOMPLEX FUZZ  cases=${COUNT} avgPropsPerType=${avg.toFixed(0)} exact=${stats.exact} unexplained=${stats.unexplained} falseNeg=${stats.falseNeg} falsePos=${stats.falsePos}` +
    `\n  wrappers used: ${JSON.stringify(usedWrappers)}` +
    `\n  TS native explanation chain named ${stats.nativeNamed}/${stats.injected} injected problems (${((100 * stats.nativeNamed) / Math.max(1, stats.injected)).toFixed(0)}%)` +
    `\n  time: TypeScript check ${(t1 - t0).toFixed(0)}ms (${nativeDiagnostics} diagnostics), TypeTangle explain ${(t2 - t1).toFixed(0)}ms for ${explained.length} errors\n`;
  console.log(summary);
  writeFileSync("/tmp/complex-fuzz-summary.txt", summary);
});
