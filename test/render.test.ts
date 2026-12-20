import { describe, it, expect } from "vitest";
import { collapseRuns, hoverMarkdown, matchedPhrase, clipPath, clipType, paramOf, displayPath } from "../src/render.ts";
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
  it("leads with the property under the cursor and lists the rest compactly", () => {
    const md = hoverMarkdown(e, at("variant="));
    expect(md.indexOf("variant")).toBeLessThan(md.indexOf("Also in this error (4)"));
    expect(md).toContain("size");
    expect(md).not.toMatch(/size.*expected/); // other rows stay one short line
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
