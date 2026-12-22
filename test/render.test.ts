import { describe, it, expect } from "vitest";
import { collapseRuns, hoverMarkdown, panelHtml, worthShowing, kindText, matchedPhrase, clipPath, clipType, paramOf, displayPath } from "../src/render.ts";
import { runCases, keys } from "./helpers.ts";
import fs from "node:fs";
import path from "node:path";
import { Session } from "../src/session.ts";

describe("render helpers", () => {
  it("never shows a scary match count", () => {
    expect(matchedPhrase(0)).toBe("");
    expect(matchedPhrase(1)).toBe("1 other part match");
    expect(matchedPhrase(923)).toBe("everything else matches");
  });
  it("clips long paths at segment boundaries, keeping the leaf", () => {
    const p = "defaultNotificationDeliveryPreferences.channelSpecificOverrides.mutedUntilTimestamp";
    const c = clipPath(p);
    expect(c.length).toBeLessThanOrEqual(56);
    expect(clipPath("a".repeat(80)).length).toBeLessThanOrEqual(56);
    expect(c.endsWith("channelSpecificOverrides.mutedUntilTimestamp")).toBe(true);
    // a long parent with a short leaf keeps the leaf whole and shortens the parent's name
    const two = clipPath(`${"featureFlagsWithPerEnvironmentRolloutPercentages[key]"}.staging`, 44);
    expect(two.length).toBeLessThanOrEqual(44);
    expect(two.endsWith(".staging")).toBe(true);
    // keeps the top-level key (it names the cluster) and the tail, elides the middle
    const d = clipPath("settings.server.tls.certificates.primary.rotation.intervalSeconds", 44);
    expect(d.startsWith("settings.….")).toBe(true);
    expect(d.endsWith("rotation.intervalSeconds")).toBe(true);
    expect(d.length).toBeLessThanOrEqual(44);
    expect(clipPath("a.b")).toBe("a.b");
  });
  it("collapses recursive path runs", () => {
    expect(collapseRuns("children[].children[].children[].children[].weight")).toBe("children[]×4.weight");
    expect(collapseRuns("a.b.a.b")).toBe("a.b.a.b");
    expect(collapseRuns("x.x.y")).toBe("x.x.y");
  });
  it("clips long unions", () => {
    const t = Array.from({ length: 30 }, (_, i) => `"member-number-${i}"`).join(" | ");
    expect(clipType(t).length).toBeLessThanOrEqual(90);
    expect(clipType(t)).toMatch(/\+\d+\)/);
  });
  it("shows onClick(event) as onClick", () => {
    expect(displayPath({ path: "onClick(event)", kind: "wrong-type", expected: "string", actual: "number" } as any)).toBe("onClick");
    expect(paramOf({ path: "onClick(event)", kind: "wrong-type", expected: "string", actual: "number" } as any)?.name).toBe("event");
  });
});

describe("rename + locations", () => {
  const r = runCases({
    typo: `
      type T = { escalationPolicyIdentifier: string; id: number };
      declare const src: { escalationPolicyId: string; id: number };
      const x: T = src;`,
  });
  it("merges a typo with the missing prop into one rename", () => {
    expect(keys(r.typo![0]!)).toEqual(["escalationPolicyId|rename"]);
  });
  it("attaches locations for click-to-jump", () => {
    const i = r.typo![0]!.result.issues[0]!;
    expect(i.source ?? i.target).toBeTruthy();
  });
});

describe("trust guards found by the real-world hunt", () => {
  const r = runCases({
    named: `
      interface Btn { a: 1; b: 1; c: 1; d: 1; e: 1; f: 1; g: 1; h: 1; i: 1; formTarget: string }
      interface Anchor { a: 1; b: 1; c: 1; d: 1; e: 1; f: 1; g: 1; h: 1; i: 1; target: string; hash: string; rel: string; ping: string; text: string; coords: string; charset: string; rev: string; shape: string; download: string }
      declare const b: Btn;
      const x: Anchor = b;`,
    literalTypo: `
      type T = { identifier: string; id: number };
      declare const s: { identifer: string; id: number };
      const x: T = s;`,
    privateField: `
      class A { #secret = 1; a = 1 }
      class B { #secret = 2; a = 1 }
      declare const b: B;
      const x: A = b;`,
  });
  it("collapses a big mismatch between two named interfaces into one wrong-type", () => {
    expect(keys(r.named![0]!)).toEqual(["(value)|wrong-type"]);
  });
  it("does not guess a rename between two named interfaces", () => {
    expect(keys(r.named![0]!).some((k) => k.endsWith("|rename"))).toBe(false);
  });
  it("still guesses a rename for an object literal type", () => {
    expect(keys(r.literalTypo![0]!)).toEqual(["identifer|rename"]);
  });
  it("never reports #private members as missing properties", () => {
    for (const e of r.privateField ?? []) expect(keys(e).join()).not.toMatch(/#/);
  });
});

describe("group headings can jump to the parent property", () => {
  const r = runCases({
    nested: `
      type T = { cfg: { a: number; b: number }; id: number };
      declare const s: { cfg: { a: string; b: string }; id: number };
      const x: T = s;`,
  });
  it("every nested problem knows its top-level property", () => {
    const issues = r.nested![0]!.result.issues;
    expect(issues.length).toBe(2);
    for (const i of issues) expect(i.parent?.source ?? i.parent?.target).toBeTruthy();
    expect(issues[0]!.parent).toEqual(issues[1]!.parent);
  });
});

describe("hover focus", () => {
  const abs = path.resolve("examples/03-react-props.tsx");
  const e = new Session().explain(abs)[0]!;
  const at = (needle: string) => fs.readFileSync(abs, "utf8").indexOf(needle) + 1;
  it("speaks only for the property under the cursor when TypeScript split the error", () => {
    const md = hoverMarkdown(e, at("variant="));
    // TypeScript's own message covers `variant`; the hover adds what it cannot: the other problems.
    expect(md).toContain("5 differences in `<Button>`");
    expect(md).toContain("`size`");
    expect(md).toContain("`onClick`");
    expect(md).not.toContain("`variant`");
    expect(md).not.toContain("Also in this error");
  });
  it("falls back to the full grouped list when the cursor is not on a property", () => {
    const md = hoverMarkdown(e, at("Button"));
    expect(md).not.toContain("Also in this error");
    expect(md).toContain("onClick");
  });
  it("without a position, shows the full list", () => {
    expect(hoverMarkdown(e)).not.toContain("Also in this error");
  });
});

describe("when TypeScript reports several separate errors", () => {
  const abs = path.resolve("examples/06-big-config.ts");
  const text = fs.readFileSync(abs, "utf8");
  const e = new Session().explain(abs)[0]!;
  const at = (needle: string) => text.lastIndexOf(needle) + 1;
  it("hover speaks only for the squiggle under the cursor", () => {
    const md = hoverMarkdown(e, at("sampleRate:"));
    expect(md).toContain("6 differences in `settings`");
    expect(md).toContain("`server.port`");
    expect(md).toContain("`logging.level`");
    expect(md).not.toContain("sampleRate");
    expect(md).not.toContain("Also in this error");
    expect(md).toContain("Open all in the TypeTangle panel");
  });
  it("finds the problem from anywhere on its property, not just its key", () => {
    const okta = hoverMarkdown(e, at('"okta"'));
    expect(okta).not.toContain("providers");
    expect(okta).toContain("`server.port`");
    const tls = hoverMarkdown(e, at("tls:"));
    expect(tls).not.toContain("tls.key");
    expect(tls).toContain("`server.port`");
  });
  it("names the parent the problems hang off, in the panel and the full hover", () => {
    expect(e.rootLabel).toBe("settings: Settings");
    const html = panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], "x");
    expect(html).toContain(">settings: Settings</td>");
    expect(hoverMarkdown(e)).toContain("**settings: Settings**");
    // flat rows: every row carries its full path from the root (muted prefix, bold leaf), no group headings
    expect(html).toMatch(/<span class="pre">server\.<wbr>tls\.<wbr><\/span>key/);
    expect(html).not.toContain('class="grp"');
    expect(hoverMarkdown(e)).toContain("**key**");
    expect(hoverMarkdown(e)).toContain("server.tls.");
    // a firmer line separates clusters of the same top-level property
    expect((html.match(/<tr class="cl /g) ?? []).length).toBe(4);
  });
  it("panel rows say which line each problem is on", () => {
    const lineAt = (loc: { start: number }) => text.slice(0, loc.start).split("\n").length;
    const html = panelHtml([{ explained: e, codeLine: "", active: false, index: 0, lineAt }], "x");
    expect(html).toContain("lines 17-25");
    expect(html).toContain("L25");
    expect(html).toContain("L20");
    expect(html).toContain("6 separate errors");
  });
});

describe("staying quiet on simple errors", () => {
  const r = runCases({
    simple: `type A = { n: number }\nconst a: A = { n: "x" };`,
    deep: `type D = { a: { b: { c: { d: number; e: string } } } }\ndeclare const src: { a: { b: { c: { d: string; e: string } } } };\nconst d: D = src;`,
    several: `type B = { n: number; s: string; t: boolean }\nconst b: B = { n: "x", s: 1, t: 2 };`,
  });
  it("skips a single plain difference, which would only repeat TypeScript", () => {
    expect(r.simple!.length).toBe(1);
    expect(worthShowing(r.simple![0]!)).toBe(false);
    expect(worthShowing(r.simple![0]!, 1)).toBe(true);
  });
  it("explains even one difference when TypeScript buries it under a wall of text", () => {
    const e = r.deep![0]!;
    expect(e.result.issues.length).toBe(1);
    expect(e.native.split("\n").length).toBeGreaterThanOrEqual(3);
    expect(worthShowing(e)).toBe(true);
  });
  it("explains an error with several differences", () => {
    expect(worthShowing(r.several![0]!)).toBe(true);
  });
  it("explains a one-difference error when TypeScript itself cut its message short", () => {
    const e = { ...r.simple![0]!, native: "Type 'X' is missing the following properties from type 'Y': a, b, c, d, and 12 more." };
    expect(worthShowing(e)).toBe(true);
  });
});

describe("callback parameters in the panel", () => {
  it("shows what you wrote as actual and what the caller passes as expected", () => {
    const abs = path.resolve("examples/03-react-props.tsx");
    const e = new Session().explain(abs)[0]!;
    const html = panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], "x");
    const row = html.split("<tr").find((r) => r.includes(">onClick</a>") || r.includes("onClick"))!;
    const [before, after] = row.split('class="exp"');
    expect(before).toContain("(event: ");
    expect(before).toContain("string");
    expect(after).toContain("MouseEvent");
    expect(after).not.toContain("string");
  });
});

describe("one TypeScript error, many problems", () => {
  it("hovering the squiggle shows every problem, even ones that point back at the attribute", () => {
    const abs = path.resolve("examples/UserCard.tsx");
    const text = fs.readFileSync(abs, "utf8");
    const e = new Session().explain(abs)[0]!;
    expect(e.ranges.length).toBe(1);
    const md = hoverMarkdown(e, text.lastIndexOf("user={") + 1);
    expect(md).not.toContain("Also in this error");
    expect(md).not.toContain("Also wrong");
    for (const p of ["id", "email", "role", "address", "theme", "notifications"]) expect(md).toContain(p);
    expect(md).toContain("6 differences");
  });
});

describe("audit regressions", () => {
  const r = runCases({
    tupleLen: `type T={pos:[number,number];name:string}\nconst src={pos:[1] as [number],name:1};\nconst t:T=src;`,
    tupleWrong: `type T={pos:[number,number,number]}\ndeclare const src:{pos:[string,number]};\nconst t:T=src;`,
    tupleLit: `const t: [string, number] = [1, "a"];`,
    bool: `type T={a:string|number;b:string}\ndeclare const s:{a:boolean;b:string};\nconst t:T=s;`,
    nulls: `type T={a:string;b:number;c:string}\ndeclare const s:{a:string|null;b:number|undefined;c:string|null|undefined};\nconst t:T=s;`,
    excess: `type T={a:string}\nconst t:T={a:"x",b:1,c:2};`,
    typo: `type T={colour:string;size:number}\nconst src={color:"red",size:"1"};\nconst t:T=src;`,
    sym: `const sym=Symbol();\ntype T={[sym]:string;a:number}\ndeclare const s:{[sym]:number;a:string};\nconst t:T=s;`,
  });
  const paths = (k: string) => r[k]![0]!.result.issues.map((i) => i.path);
  it("compares tuples element by element instead of walking array methods", () => {
    expect(paths("tupleLen")).toEqual(["pos[1]", "name"]);
    expect(paths("tupleWrong")).toEqual(["pos[0]", "pos[2]"]);
    expect(paths("tupleLit")).toEqual(["[0]", "[1]"]);
  });
  it("reports boolean once, not as true and false", () => {
    const issues = r.bool![0]!.result.issues;
    expect(issues.length).toBe(1);
    expect(issues[0]!.actual).toBe("boolean");
  });
  it("says null when it is null and undefined when it is undefined", () => {
    const [a, b, c] = r.nulls![0]!.result.issues;
    expect(kindText(a!)).toBe("Possibly null");
    expect(kindText(b!)).toBe("Possibly undefined");
    expect(kindText(c!)).toBe("Possibly null/undefined");
    expect(hoverMarkdown(r.nulls![0]!)).toContain("may be `null`");
  });
  it("does not suggest one-letter names for each other", () => {
    for (const i of r.excess![0]!.result.issues) expect(i.note ?? "").not.toContain("did you mean");
  });
  it("still catches real typos, including swapped letters", () => {
    const rename = r.typo![0]!.result.issues.find((i) => i.kind === "rename");
    expect(rename?.expected).toBe("colour");
  });
  it("names symbol keys as written", () => {
    expect(paths("sym")).toContain("[sym]");
    expect(paths("sym").join()).not.toContain("__@");
  });
});

describe("what you actually wrote", () => {
  it("shows the literal you wrote, and explains widening when the literal would have fit", () => {
    const r = runCases({
      widen: `type R="admin"|"user"\ntype T={role:R;n:number}\nconst src={role:"admin",n:"1"};\nconst t:T=src;`,
      notIn: `type R="admin"|"user"\ntype T={role:R}\nconst src={role:"owner"};\nconst t:T=src;`,
    });
    const widen = r.widen![0]!.result.issues;
    expect(widen.find((i) => i.path === "role")?.note).toContain("widened to string");
    expect(widen.find((i) => i.path === "n")?.actual).toBe('"1"');
    expect(r.notIn![0]!.result.issues[0]!.actual).toBe('"owner"');
  });
});

describe("hover rows stay on one line", () => {
  const e = runCases({
    long: `type C = { organizationDisplayNameForInvoicesAndLegalDocuments: string; defaultNotificationDeliveryPreferences: { emailDigestFrequencyInHours: number } };
declare const src: { organizationDisplayNameForInvoicesAndLegalDocuments: number; defaultNotificationDeliveryPreferences: { emailDigestFrequencyInHours: string } };
const config: C = src;`,
  }).long![0]!;
  it("puts the name and the types on the same row, even for long names", () => {
    const rows = hoverMarkdown(e).split("\n").filter((l) => l.includes("$(error)"));
    expect(rows).toHaveLength(2);
    for (const row of rows) expect(row).toContain("→");
  });
});
