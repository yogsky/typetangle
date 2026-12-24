import { describe, expect, it } from "vitest";
import { runCases, keys } from "./helpers.ts";
import { virtualProgram, explainAll, formatReport } from "../src/explain.ts";

const results = runCases({
  order: `
    interface Address { street: string; city: string; zip: string; geo: { lat: number; lng: number } }
    interface Item { sku: string; qty: number; price: number; tags: string[] }
    interface Order { id: number; status: "open" | "paid" | "shipped";
      customer: { name: string; email: string; address: Address; phone?: string };
      items: Item[]; total: number; meta: Record<string, string> }
    declare const r: { id: string; status: "open" | "paid" | "refunded";
      customer: { name: string; email?: string; address: { street: string; city: string; geo: { lat: number } } };
      items: { sku: string; qty: number; price: number | undefined }[]; total: number; meta: Record<string, number> };
    const o: Order = r;`,
  union: `
    type Shape = { kind: "circle"; r: number } | { kind: "square"; side: number; color: string };
    declare const s: { kind: "square"; side: string };
    const x: Shape = s;`,
  callback: `
    interface Props { onSave: (id: number, draft: { title: string }) => Promise<void>; label: string }
    declare const p: { onSave: (id: string, draft: { title: string }) => void; label: string };
    const q: Props = p;`,
  recursive: `
    interface TreeNode { id: number; children: TreeNode[]; parent?: TreeNode }
    declare const t: { id: number; children: { id: string; children: any[] }[] };
    const n: TreeNode = t;`,
  arg: `
    interface Cfg { retries: number; endpoints: { name: string; url: string }[] }
    declare function configure(c: Cfg): void;
    declare const raw: { retries: string; endpoints: { name: string }[] };
    configure(raw);`,
  literalOnly: `const n: number = "hello";`,
  promise: `
    declare const p: Promise<{ id: string }>;
    const q: Promise<{ id: number; name: string }> = p;`,
  typo: `
    interface Style { color?: string; width?: number; margin?: number }
    const s: Style = { colour: "red", width: 10 };`,
  fine: `
    interface A { x: number; y?: string }
    declare const a: { x: number };
    const b: A = a;`,
});

describe("known answers", () => {
  it("order: finds every real problem, not just the first", () => {
    expect(results.order).toHaveLength(1);
    expect(keys(results.order![0]!)).toEqual(
      [
        "id|wrong-type",
        "status|wrong-type",
        "customer.email|maybe-undefined",
        "customer.address.zip|missing",
        "customer.address.geo.lng|missing",
        "items[].price|maybe-undefined",
        "items[].tags|missing",
        "meta[key]|wrong-type",
      ].sort(),
    );
  });

  it("union: explains against the member its tag names", () => {
    expect(keys(results.union![0]!)).toEqual(["color|missing", "side|wrong-type"].sort());
    expect(results.union![0]!.result.issues[0]!.when).toEqual([{ at: "", prop: "kind", values: ['"square"'] }]);
  });

  it("callback: reports param and return mismatches", () => {
    const k = keys(results.callback![0]!);
    expect(k).toContain("onSave(id)|wrong-type");
    expect(k).toContain("onSave()|wrong-type");
  });

  it("recursive: terminates and finds the nested problems", () => {
    expect(keys(results.recursive![0]!)).toEqual(["children[].id|wrong-type"]);
  });

  it("call argument: resolves the parameter type", () => {
    expect(keys(results.arg![0]!)).toEqual(["endpoints[].url|missing", "retries|wrong-type"].sort());
  });

  it("plain primitive mismatch yields a single leaf", () => {
    expect(keys(results.literalOnly![0]!)).toEqual(["(value)|wrong-type"]);
  });

  it("generic references diff their type arguments", () => {
    expect(keys(results.promise![0]!)).toEqual(["id|wrong-type", "name|missing"].sort());
  });

  it("excess properties are named, with a did-you-mean", () => {
    const issue = results.typo![0]!.result.issues[0]!;
    expect(issue).toMatchObject({ path: "colour", kind: "unknown-prop" });
    expect(issue.hint).toEqual({ name: "color", fits: true });
  });

  it("assignable code produces no explanation", () => {
    expect(results.fine).toEqual([]);
  });

  it("never claims zero problems for a real error", () => {
    for (const list of Object.values(results)) for (const e of list) expect(e.result.issues.length).toBeGreaterThan(0);
  });
});

describe("real @types/react", () => {
  const { program } = virtualProgram({
    "real.tsx": `
      import { useState } from "react";
      interface User { id: number; name: string; email: string; settings: { theme: "light" | "dark"; notifications: { email: boolean; push: boolean } } }
      export function A() {
        const [, setUser] = useState<User | null>(null);
        setUser({ id: "7", name: "x", settings: { theme: "blue", notifications: { email: true } } });
        return <button type="foo" onClick="go" style={{ colour: "red", width: {} }} disabled="yes" />;
      }`,
  });
  const found = explainAll(program);
  it("setState with a union of value | updater explains against the value, not the function", () => {
    const e = found.find((x) => keys(x).includes("id|wrong-type"))!;
    expect(keys(e)).toEqual(["id|wrong-type", "email|missing", "settings.theme|wrong-type", "settings.notifications.push|missing"].sort());
  });
  it("intrinsic elements: finds all bad attributes and the CSS typo, with no string-method noise", () => {
    const e = found.find((x) => keys(x).includes("type|wrong-type"))!;
    expect(keys(e)).toEqual(
      ["type|wrong-type", "onClick|wrong-type", "style.width|wrong-type", "style.colour|unknown-prop", "disabled|wrong-type"].sort(),
    );
    expect(e.result.issues.find((i) => i.path === "style.colour")!.hint).toEqual({ name: "color", fits: true });
  });
});

describe("jsx", () => {
  const { program } = virtualProgram({
    "card.tsx": `
      interface CardProps { title: string; items: { id: number; label: string }[]; onSelect: (id: number) => void; variant?: "a" | "b" }
      declare function Card(p: CardProps): null;
      export const x = <Card title={42} items={[{ id: "1" }]} variant="c" />;`,
  });
  const found = explainAll(program);
  it("explains attribute mismatches", () => {
    const flat = found.flatMap((e) => keys(e));
    expect(flat).toContain("title|wrong-type");
    expect(flat.some((k) => k.startsWith("items[0]."))).toBe(true);
    expect(flat).toContain("variant|wrong-type");
  });
  it("prints a readable report", () => {
    expect(found.map(formatReport).join("\n")).toContain("5 mismatches");
  });
});
