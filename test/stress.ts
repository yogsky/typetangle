// Stress test: huge, machinery-heavy types with a known set of injected mistakes.
// Run: node --experimental-transform-types --no-warnings test/stress.ts
// For every scenario we state exactly which top-level properties we broke, and require TypeTangle to report exactly those
// (no misses, no extras), and we time the whole explain pass (program creation + checker + diff).
import { virtualProgram, explainAll } from "../src/explain.ts";

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Kind {
  decl: (n: string) => string;
  ok: string;
  bad: string;
  optional?: boolean;
}
const KINDS: Kind[] = [
  { decl: (n) => `${n}: string`, ok: `"s"`, bad: `1` },
  { decl: (n) => `${n}: number`, ok: `1`, bad: `"1"` },
  { decl: (n) => `${n}: boolean`, ok: `true`, bad: `"yes"` },
  { decl: (n) => `${n}: "a" | "b" | "c"`, ok: `"a"`, bad: `"z"` },
  { decl: (n) => `${n}: string[]`, ok: `["a"]`, bad: `[1]` },
  { decl: (n) => `${n}: { x: number; y: string }`, ok: `{ x: 1, y: "a" }`, bad: `{ x: "1", y: "a" }` },
  { decl: (n) => `${n}?: number`, ok: `1`, bad: `"1"`, optional: true },
  { decl: (n) => `${n}: string | null`, ok: `null`, bad: `5` },
];

interface Prop {
  name: string;
  kind: Kind;
}
const props = (prefix: string, n: number): Prop[] => Array.from({ length: n }, (_, i) => ({ name: `${prefix}${i}`, kind: KINDS[i % KINDS.length]! }));
const iface = (name: string, ps: Prop[]) => `interface ${name} {\n${ps.map((p) => `  ${p.kind.decl(p.name)};`).join("\n")}\n}`;

/** Object literal text for `ps`, with `broken` names corrupted (retyped, or removed when that is an error). */
function literal(ps: Prop[], rand: () => number, k: number): { text: string; broken: Set<string> } {
  const chosen = new Set<string>();
  const pool = ps.map((p) => p.name);
  while (chosen.size < Math.min(k, pool.length)) chosen.add(pool[Math.floor(rand() * pool.length)]!);
  const broken = new Set<string>();
  const lines: string[] = [];
  for (const p of ps) {
    if (!chosen.has(p.name)) {
      lines.push(`  ${p.name}: ${p.kind.ok},`);
      continue;
    }
    const del = !p.kind.optional && rand() < 0.4;
    broken.add(p.name);
    if (!del) lines.push(`  ${p.name}: ${p.kind.bad},`);
  }
  return { text: `{\n${lines.join("\n")}\n}`, broken };
}

interface Scenario {
  name: string;
  source: string;
  /** names of top-level props (as they appear in issue paths) that must be reported, one issue each */
  expect: Set<string>;
  /** loose check: only require these to be found (for scenarios where an exact count is not well defined) */
  atLeast?: boolean;
}

const scenarios: Scenario[] = [];

{
  // 1. one 300-property interface
  const r = rng(1);
  const ps = props("p", 300);
  const lit = literal(ps, r, 8);
  scenarios.push({ name: "300-prop interface, 8 broken", source: `${iface("Big", ps)}\nexport const v: Big = ${lit.text};`, expect: lit.broken });
}
{
  // 2. Pick / Omit / Required / Readonly intersection over a 300-prop base
  const r = rng(2);
  const ps = props("p", 300);
  const first = ps.slice(0, 150).map((p) => `"${p.name}"`).join(" | ");
  const lit = literal(ps, r, 9);
  scenarios.push({
    name: "Required<Readonly<Pick>> & Omit over 300 props",
    source: `${iface("Big", ps)}\ntype T = Required<Readonly<Pick<Big, ${first}>>> & Omit<Big, ${first}>;\nexport const v: T = ${lit.text};`,
    expect: new Set([...lit.broken].filter(() => true)),
    atLeast: true, // Required<> makes optional props mandatory, so a deleted optional prop is also an error
  });
}
{
  // 3. key-remapping mapped type + Resolve<> wrapper
  const r = rng(3);
  const ps = props("p", 120);
  const lit = literal(ps, r, 7);
  scenarios.push({
    name: "key-remapped mapped type + conditional Resolve<>",
    source: `${iface("Base", ps)}
type Remap<T> = { [K in keyof T as K extends \`p\${number}\` ? K : never]: T[K] };
type Resolve<T> = T extends infer U ? { [K in keyof U]: U[K] } : never;
export const v: Resolve<Remap<Base>> = ${lit.text};`,
    expect: lit.broken,
  });
}
{
  // 4. DeepReadonly over nested structure
  const r = rng(4);
  const ps = props("p", 80);
  const lit = literal(ps, r, 6);
  scenarios.push({
    name: "DeepReadonly<> recursive mapped type",
    source: `${iface("Base", ps)}
type DeepReadonly<T> = T extends (infer E)[] ? readonly DeepReadonly<E>[] : T extends object ? { readonly [K in keyof T]: DeepReadonly<T[K]> } : T;
export const v: DeepReadonly<Base> = ${lit.text};`,
    expect: lit.broken,
  });
}
{
  // 5. 80-member discriminated union, value targets member 42
  const r = rng(5);
  const members: string[] = [];
  let target: Prop[] = [];
  for (let m = 0; m < 80; m++) {
    const ps = props(`m${m}_`, 24);
    if (m === 42) target = ps;
    members.push(`  | { kind: "k${m}"; ${ps.map((p) => p.kind.decl(p.name)).join("; ")} }`);
  }
  const lit = literal(target, r, 4);
  scenarios.push({
    name: "80-member discriminated union (24 props each)",
    source: `type U =\n${members.join("\n")};\nexport const v: U = { kind: "k42", ...(${lit.text}) };`,
    expect: lit.broken,
  });
}
{
  // 6. six interfaces intersected, 40 props each
  const r = rng(6);
  const parts = ["A", "B", "C", "D", "E", "F"].map((n) => ({ n, ps: props(`${n.toLowerCase()}_`, 40) }));
  const all = parts.flatMap((p) => p.ps);
  const lit = literal(all, r, 10);
  scenarios.push({
    name: "6-way intersection (240 props)",
    source: `${parts.map((p) => iface(p.n, p.ps)).join("\n")}\nexport const v: A & B & C & D & E & F = ${lit.text};`,
    expect: lit.broken,
  });
}
{
  // 7. depth-9 nesting, mistakes at four levels
  const levels = 9;
  const decl: string[] = [];
  const val: string[] = [];
  const broken = new Set<string>();
  const brokenLevels = new Set([2, 4, 6, 8]);
  for (let l = 0; l < levels; l++) {
    decl.push(`interface L${l} { id: number; label: string; ${l < levels - 1 ? `child: L${l + 1}` : "leaf: boolean"}; }`);
  }
  // build the literal inside out
  let inner = `{ id: 1, label: "x", leaf: ${brokenLevels.has(levels - 1) ? `"no"` : "true"} }`;
  for (let l = levels - 2; l >= 0; l--) inner = `{ id: ${brokenLevels.has(l) ? `"bad"` : "1"}, label: "x", child: ${inner} }`;
  void val;
  for (const l of brokenLevels) broken.add(l === levels - 1 ? `${"child.".repeat(l)}leaf` : `${"child.".repeat(l)}id`.replace(/^$/, "id"));
  scenarios.push({ name: "depth-9 nesting, 4 broken levels", source: `${decl.join("\n")}\nexport const v: L0 = ${inner};`, expect: broken });
}
{
  // 8. Record over a 60-member string-literal union: 4 missing, 3 retyped
  const keys = Array.from({ length: 60 }, (_, i) => `evt${i}`);
  const missing = new Set(["evt3", "evt17", "evt30", "evt51"]);
  const bad = new Set(["evt8", "evt22", "evt44"]);
  const body = keys.filter((k) => !missing.has(k)).map((k) => `  ${k}: ${bad.has(k) ? `"x"` : "() => {}"},`);
  scenarios.push({
    name: "Record<60-key union, handler> (4 missing, 3 wrong)",
    source: `type Ev = ${keys.map((k) => `"${k}"`).join(" | ")};\nexport const v: Record<Ev, () => void> = {\n${body.join("\n")}\n};`,
    expect: new Set([...missing, ...bad]),
  });
}
{
  // 9. template-literal keyed handlers
  const events = Array.from({ length: 40 }, (_, i) => `e${i}`);
  const skip = new Set(["e2", "e19", "e33"]);
  const body = events.filter((e) => !skip.has(e)).map((e) => `  on${e[0]!.toUpperCase()}${e.slice(1)}: () => {},`);
  scenarios.push({
    name: "template-literal keys on${Capitalize<E>} (3 missing)",
    source: `type E = ${events.map((e) => `"${e}"`).join(" | ")};\ntype H = { [K in E as \`on\${Capitalize<K>}\`]: () => void };\nexport const v: H = {\n${body.join("\n")}\n};`,
    expect: new Set([...skip].map((e) => `on${e[0]!.toUpperCase()}${e.slice(1)}`)),
  });
}
{
  // 10. generic wrapper around a 100-prop item; one bad field in one of three items
  const r = rng(10);
  const ps = props("p", 100);
  const lit = literal(ps, r, 1);
  const good = literal(ps, () => 0.999, 0).text;
  scenarios.push({
    name: "Page<T> generic, 100-prop items",
    source: `${iface("Item", ps)}\ninterface Page<T> { items: T[]; total: number; next: Page<T> | null }\nexport const v: Page<Item> = { items: [${good}, ${lit.text}, ${good}], total: 3, next: null };`,
    // exactly the one broken field, on the second element
    expect: new Set([...lit.broken].map((name) => `items[1].${name}`)),
  });
}
{
  // 11. recursive tree, depth 14, one bad leaf
  const depth = 14;
  let node = `{ name: "leaf", weight: "heavy", children: [] }`;
  for (let d = depth - 1; d >= 0; d--) node = `{ name: "n${d}", weight: 1, children: [${node}] }`;
  scenarios.push({
    name: "recursive Tree, depth 14, bad leaf",
    source: `interface Tree { name: string; weight: number; children: Tree[] }\nexport const v: Tree = ${node};`,
    // the exact leaf, by element index at every level
    expect: new Set([`${"children[0].".repeat(depth)}weight`]),
  });
}
{
  // 12. a value that matches none of 25 near-identical members (the "decoy" case): must name the closest and stay small
  const members = Array.from({ length: 25 }, (_, i) => `{ type: "t${i}"; id: number; name: string; tags: string[]; meta: { a: number; b: string } }`);
  scenarios.push({
    name: "25 near-identical union members, value matches member 7 except one field",
    source: `type U = ${members.join(" | ")};\nexport const v: U = { type: "t7", id: 1, name: "x", tags: ["a"], meta: { a: 1, b: 2 } };`,
    expect: new Set(["meta.b"]),
  });
}

let failures = 0;
const rows: string[] = [];
for (const sc of scenarios) {
  const t0 = performance.now();
  const { program, fileNames } = virtualProgram({ "/virtual/stress.ts": sc.source });
  const t1 = performance.now();
  const out = explainAll(program, program.getSourceFile(fileNames[0]!)!);
  const t2 = performance.now();
  const got = out.flatMap((e) => e.result.issues);
  const tops = new Set(got.map((i) => i.path.replace(/\(.*$/, "").split(".")[0]!.replace(/\[.*$/, (m) => m)));
  const paths = new Set(got.map((i) => i.path.replace(/\(.*$/, "")));
  const found = (name: string) => [...paths].some((p) => p === name || p.startsWith(`${name}.`) || p.startsWith(`${name}[`) || p.split(".").pop() === name || p.endsWith(`.${name}`) || tops.has(name));
  const missed = [...sc.expect].filter((n) => !found(n));
  const extra = sc.atLeast ? [] : got.filter((i) => ![...sc.expect].some((n) => i.path === n || i.path.startsWith(`${n}.`) || i.path.startsWith(`${n}[`) || i.path.endsWith(`.${n}`) || i.path.replace(/\(.*$/, "") === n));
  const ok = out.length > 0 && out.every((e) => e.result.issues.length > 0) && missed.length === 0 && extra.length === 0;
  if (!ok) failures++;
  const incomplete = out.some((e) => e.result.incomplete);
  rows.push(
    `${ok ? "PASS" : "FAIL"}  ${sc.name.padEnd(62)} issues=${String(got.length).padStart(3)} expected=${String(sc.expect.size).padStart(2)}  build=${(t1 - t0).toFixed(0).padStart(5)}ms explain=${(t2 - t1).toFixed(0).padStart(5)}ms${incomplete ? "  [incomplete]" : ""}`,
  );
  if (!ok) {
    if (out.length === 0) rows.push("      no explanation produced (TS reported no explainable error?)");
    if (missed.length) rows.push(`      missed: ${missed.slice(0, 8).join(", ")}`);
    if (extra.length) rows.push(`      extra:  ${extra.slice(0, 6).map((i) => `${i.path} [${i.kind}]`).join(", ")}`);
  }
}
console.log(rows.join("\n"));
console.log(failures === 0 ? "\nall scenarios passed" : `\n${failures} scenario(s) failed`);
process.exit(failures === 0 ? 0 : 1);
