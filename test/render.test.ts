import { describe, it, expect } from "vitest";
import { collapseRuns, hoverMarkdown, panelHtml, worthShowing, kindText, matchedPhrase, clipPath, clipType, displayPath } from "../src/render.ts";
import { runCases, keys } from "./helpers.ts";
import fs from "node:fs";
import path from "node:path";
import { Session } from "../src/session.ts";

describe("render helpers", () => {
  it("never shows a scary match count", () => {
    expect(matchedPhrase(0)).toBe("");
    expect(matchedPhrase(1)).toBe("1 other property matches");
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
  it("names the parameter a callback mismatch is in, and a root value by what it is called", () => {
    expect(displayPath({ path: "onClick(event)", kind: "wrong-type", expected: "string" })).toBe("onClick(event)");
    expect(displayPath({ path: "", kind: "wrong-type", expected: "number", subject: "options" })).toBe("options");
    expect(displayPath({ path: "(label)", kind: "wrong-type", expected: "number", subject: "log" })).toBe("log(label)");
    expect(displayPath({ path: "", kind: "wrong-type", expected: "number" })).toBe("value");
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
  const abs = path.resolve("test/fixtures/03-react-props.tsx");
  const e = new Session().explain(abs)[0]!;
  const at = (needle: string) => fs.readFileSync(abs, "utf8").indexOf(needle) + 1;
  it("speaks only for the property under the cursor when TypeScript split the error", () => {
    // `variant` is one plain mismatch and the others have errors of their own: they are counted, not named.
    expect(hoverMarkdown(e, at("variant="))).toMatch(/^4 other issues in `<Button>` · \[Open comparison\]/);
    const md = hoverMarkdown(e, at("onClick="));
    expect(md).toMatch(/onClick › .*\*\*event\*\*.*\| Accepts `string` \| Must accept /);
    expect(md).not.toMatch(/variant|size|disabled/);
  });
  it("leaves every one of them in the panel", () => {
    const html = panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], "x");
    for (const p of ["variant", "size", "onClick › event", "style.colour", "disabled"]) expect(html).toContain(`title="${p}"`);
  });
});

describe("when TypeScript reports several separate errors", () => {
  const abs = path.resolve("test/fixtures/06-big-config.ts");
  const text = fs.readFileSync(abs, "utf8");
  const e = new Session().explain(abs)[0]!;
  const at = (needle: string) => text.lastIndexOf(needle) + 1;
  it("hover speaks only for the squiggle under the cursor", () => {
    for (const p of ["sampleRate:", '"okta"']) expect(hoverMarkdown(e, at(p))).toMatch(/^5 other issues in `settings` · \[Open comparison\]/);
    const tls = hoverMarkdown(e, at("tls:"));
    expect(tls).toMatch(/server\.tls\..*\*\*key\*\*.*\| Missing \| /);
    expect(tls).not.toMatch(/port|level|sampleRate|more|mismatches/);
    const md = hoverMarkdown(e, at("password:"));
    expect(md).toMatch(/^Did you mean \[`pass`\]/);
    expect(md).not.toMatch(/port|level|sampleRate/);
  });
  it("names the parent in the panel, and says a shared path once", () => {
    expect(e.rootLabel).toBe("settings: Settings");
    const html = panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], "x");
    expect(html).toContain('<code class="t-type">Settings</code></span><span class="count"> · 6 mismatches</span></h3>');
    expect(html.match(/>settings</g)).toHaveLength(1); // not repeated under the heading
    // one problem per parent here, so each row carries its own full path (muted prefix, bold leaf)
    expect(html).toMatch(/<span class="pre">server<wbr>\.tls<wbr>\.<\/span><b>key<\/b>/);
    expect(html).not.toContain('class="group"');
  });
  it("panel rows say which line each problem is on", () => {
    const lineAt = (loc: { start: number }) => text.slice(0, loc.start).split("\n").length;
    const html = panelHtml([{ explained: e, codeLine: "", active: false, index: 0, lineAt }], "x");
    expect(html).toContain("line 17</button>");
    expect(html).toContain("L25");
    expect(html).toContain("L20");
    expect(html).not.toContain("separate errors");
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
  it("shows what your callback accepts as actual and what it must accept as expected", () => {
    const abs = path.resolve("test/fixtures/03-react-props.tsx");
    const e = new Session().explain(abs)[0]!;
    const html = panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], "x");
    const row = html.split('class="r item').find((r) => r.includes("<b>event</b>"))!;
    const [actual, expected] = row.split('class="now"')[1]!.split('class="exp"');
    expect(actual).toContain("Accepts ");
    expect(actual).toContain("string");
    expect(expected).toContain("Must accept ");
    expect(expected).toContain("MouseEvent");
    expect(expected).not.toContain("string");
  });
});

describe("one TypeScript error, many problems", () => {
  it("hovering the squiggle shows every problem, even ones that point back at the attribute", () => {
    const abs = path.resolve("test/fixtures/UserCard.tsx");
    const text = fs.readFileSync(abs, "utf8");
    const e = new Session().explain(abs)[0]!;
    expect(e.ranges.length).toBe(1);
    const md = hoverMarkdown(e, text.lastIndexOf("user={") + 1);
    expect(md).not.toContain("Also in this error");
    expect(md).not.toContain("Also wrong");
    // the preview shows the first few and says how many are left; none of it is narrowed to one property
    expect(md).toContain("+3 more");
    const html = panelHtml([{ explained: e, codeLine: "", active: false, index: 0 }], "x");
    for (const p of ["id", "email", "role", "address", "theme", "notifications"]) expect(html).toContain(p);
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
  it("does not take the text \"null\" for null, nor lose it in a type that is cut short", () => {
    const word = (type: string) => kindText(runCases({ n: `declare const s: { v: ${type}; w: 1 }; const t: { v: ${type.replace(/ \| (?:null|undefined)$/, "")}; w: 2 } = s;` }).n![0]!.result.issues.find((x) => x.kind === "maybe-undefined")!);
    expect(word('"null" | "x" | undefined')).toBe("May be undefined");
    expect(word(`${Array.from({ length: 30 }, (_, k) => `"member${k}"`).join(" | ")} | null`)).toBe("May be null");
  });
  it("says null when it is null and undefined when it is undefined", () => {
    const [a, b, c] = r.nulls![0]!.result.issues;
    expect(kindText(a!)).toBe("May be null");
    expect(kindText(b!)).toBe("May be undefined");
    expect(kindText(c!)).toBe("May be null/undefined");
    expect(hoverMarkdown(r.nulls![0]!)).toMatch(/\*\*b\*\*.*\| <code>number.*<strong>undefined<\/strong>/);
  });
  it("does not suggest one-letter names for each other", () => {
    for (const i of r.excess![0]!.result.issues) expect(i.hint).toBeUndefined();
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

describe("a hover line has the name and both types", () => {
  const e = runCases({
    long: `type C = { organizationDisplayNameForInvoicesAndLegalDocuments: string; defaultNotificationDeliveryPreferences: { emailDigestFrequencyInHours: number } };
declare const src: { organizationDisplayNameForInvoicesAndLegalDocuments: number; defaultNotificationDeliveryPreferences: { emailDigestFrequencyInHours: string } };
const config: C = src;`,
  }).long![0]!;
  it("even for long names", () => {
    expect(hoverMarkdown(e)).toMatch(/\*\*emailDigestFrequencyInHours\*\*.*\| `string` \| \[`number`\]/);
  });
});
