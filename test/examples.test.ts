/**
 * examples/ is what people open first, so it has to look like their own code: a contract that changed on one side. This pins
 * what TypeScript and TypeTangle say about each file, that adapting to the change clears it, and that nothing in it is contrived.
 * Edge cases are in test/fixtures.
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { combined, hoverMarkdown, panelHtml, plainParts, plainTitle, sides, summarize } from "../src/render.ts";
import type { Explained } from "../src/explain.ts";
import { whenText } from "../src/when.ts";
import { Session } from "../src/session.ts";

const dir = path.resolve(import.meta.dirname, "../examples");
const files = fs.readdirSync(dir).filter((f) => /\.tsx?$/.test(f));
const read = (file: string) => fs.readFileSync(path.join(dir, file), "utf8");
const config = ts.parseJsonConfigFileContent(ts.readConfigFile(path.join(dir, "tsconfig.json"), ts.sys.readFile).config, ts.sys, dir);
const program = ts.createProgram(config.fileNames, config.options);
const session = new Session();

const native = (file: string) => {
  const sf = program.getSourceFile(path.join(dir, file))!;
  return program.getSemanticDiagnostics(sf).map((d) => `${sf.getLineAndCharacterOfPosition(d.start!).line + 1} TS${d.code}`);
};
const cache = new Map<string, Explained[]>();
const explain = (file: string) => cache.get(file) ?? cache.set(file, session.explain(path.join(dir, file))).get(file)!;

/** A finding as a reader gets it: where, what there is, what is needed, and any lead. */
const row = (i: Explained["result"]["issues"][number]) =>
  [
    i.kind === "no-property" ? `${i.path}: doesn't exist` : `${i.path}: ${plainParts(sides(i).actual)} -> ${plainParts(sides(i).expected)}`,
    ...(i.when ? [`when ${whenText(i.when)}`] : []),
    ...(i.onMembers?.when ? [`exists when ${whenText(i.onMembers.when)}`] : []),
    ...(i.alternatives ?? []).map((a) => `${a.basis === "same-name" ? "exists at" : "did you mean"} ${a.path}`),
    ...(i.hint ? [`did you mean ${i.hint.name}`] : []),
  ].join(" | ");

describe("the examples", () => {
  it.each(files)("%s", (file) => {
    expect({
      typescript: native(file),
      typetangle: Object.fromEntries(explain(file).map((e) => [`${(e.sites ?? [{ line: e.line }]).map((s) => s.line).join(",")}: ${plainTitle(summarize(e))}`, combined(e.result.issues).map(row)])),
    }).toMatchSnapshot();
  });

  it.each(files)("%s is in the README, stands alone and reads like application code", (file) => {
    const text = read(file);
    expect(fs.readFileSync(path.join(dir, "README.md"), "utf8")).toContain(`| \`${file}\` |`);
    for (const m of text.matchAll(/from "([^"]+)"/g)) expect(["zod", "react", "react-hook-form"]).toContain(m[1]!);
    // Nothing declared out of thin air, and no type forced or switched off.
    expect(text).not.toMatch(/^\s*(export )?declare /m);
    const sf = program.getSourceFile(path.join(dir, file))!;
    const visit = (n: ts.Node) => {
      expect(n.kind, `any in ${file}`).not.toBe(ts.SyntaxKind.AnyKeyword);
      if (ts.isAsExpression(n)) expect(n.type.getText(sf)).toBe("const");
      ts.forEachChild(n, visit);
    };
    visit(sf);
    expect(text).not.toMatch(/@ts-/);
    expect(Math.max(...text.split("\n").map((l) => l.length)), "a line too long to read").toBeLessThanOrEqual(150);
  });

  it("says something in the panel about every file, and leads there from every hover", () => {
    for (const f of files) {
      const list = explain(f);
      expect(list.length, f).toBeGreaterThan(0);
      expect(panelHtml(list.map((explained, index) => ({ explained, codeLine: "", active: false, index })), f)).toContain("<section");
      for (const e of list) for (const r of e.ranges) expect(hoverMarkdown(e, r.start) ?? "Open comparison").toContain("Open comparison");
    }
  });
});

it("shows all of the product card's mismatches in the hover, as in the README's picture", () => {
  const [e, ...more] = explain("08-product-page.tsx");
  expect(more).toEqual([]);
  expect(read("08-product-page.tsx")).toContain("<ProductCard {...product} />");
  const names = [...hoverMarkdown(e!)!.matchAll(/^\|.*?\*\*(\w+)\*\*/gm)].map((m) => m[1]);
  expect(names).toEqual(["image", "price", "stock"]);
  expect(hoverMarkdown(e!)).not.toMatch(/…|\+\d+ more/);
});

/** Each file is about one change to a contract. Making up for it, on the side that was left behind, has to clear every error in the file. */
describe("adapting to the change clears the file", () => {
  const changes: Record<string, [now: string, then: string][]> = {
    "01-order-api.ts": [["Promise<OrderResponse>", "Promise<Order>"]],
    "02-zod-profile.ts": [["z.email().optional()", "z.email()"], ["z.url().nullable()", "z.url().optional()"], [', "guest"', ""], ["z.iso.datetime()", "z.coerce.date()"]],
    "03-button-props.tsx": [['variant="danger" size="large" isLoading=', 'variant="destructive" size="lg" loading=']],
    "04-cart-actions.tsx": [['code: String(form.get("coupon"))', 'coupon: { code: String(form.get("coupon")), percentOff: 10 }'], ["event.target.value ", "event.target.valueAsNumber "]],
    "05-profile-form.tsx": [["useForm({ defaultValues: user })", 'useForm({ defaultValues: { name: user.name, company: "", phone: { countryCode: "", number: user.phone }, address: { street: user.address, city: "", postalCode: "" } } })']],
    "06-app-config.ts": [['"8080"', "8080"], ['billing.pem" }', 'billing.pem", key: "/etc/ssl/billing.key" }'], ['"okta"', '"saml"'], ["password:", "pass:"], ['"verbose"', '"debug"'], ['"0.1"', "0.1"]],
    "07-google-scopes.ts": [['calendar.events"]', 'calendar.events.readonly"]'], ["drive.readonly", "drive.file"]],
    "08-product-page.tsx": [["  image: string;", "  image: { url: string; alt: string };"], ["price: number; stock: number }", "price: string; stock: number | null }"], ["src={image} alt={title}", "src={image.url} alt={image.alt}"], ["=> variant.price)", "=> Number(variant.price))"], ["variant.stock > 0", "variant.stock !== 0"]],
    "09-api-errors.tsx": [["message: string[] }", "message: string }"], ["message: { code: string; detail: string } }", "message: string }"]],
    "10-session-moved.ts": [["session.displayName", "session.user.displayName"], ["session.avatarUrl", "session.user.avatarUrl"], ["{ accessExpires, refreshExpires }", "{ expires }"], ["accessExpires <", "expires.access <"], ["refreshExpires >", "expires.refresh >"], ["  localStorage", "  if (result.ok) localStorage"]],
    "11-analytics-events.ts": [["userId: user.id })", 'userId: String(user.id), source: "web" as const })'], ["return [from, now]", "return { from, to: now }"]],
    "12-invoice-email.ts": [["  email: string | null;\n  locale: string;\n  total: string;", '  email: string;\n  locale: "en" | "de" | "fr";\n  total: number;'], ['locale: "en", total', 'locale: "en" as const, total']],
    "13-chat-callbacks.ts": [["{ roomId, mentions }: { roomId: number; mentions: string[] }", "{ roomId, text }: ChatMessage"], ["Map<number", "Map<string"], ["mentions.length", "text.split('@').length - 1"], ["removeUser(userId: string)", "removeUser(userId: string | null)"], ["  onlineUsers.delete", "  if (userId) onlineUsers.delete"]],
    "14-saved-settings.ts": [["readSaved(): SettingsV1", "readSaved(): Settings"]],
    "15-invoice-table.ts": [["{ sortKey, direction, page, pageSize, signal }", "{ sort: { key: sortKey, direction }, paging: { page, pageSize }, signal }"], ['{ sortKey: "dueDate", direction: "desc", page: 1, pageSize: 20 }', '{ sort: { key: "dueDate", direction: "desc" }, paging: { page: 1, pageSize: 20 } }']],
    "16-map-coordinates.ts": [["type LngLat = [lng: number, lat: number];", "type LngLat = LatLng;"], ["[13.09, 52.34]", "{ lng: 13.09, lat: 52.34 }"], ["[13.76, 52.68]", "{ lng: 13.76, lat: 52.68 }"], ["return [(southWest.lng + northEast.lng) / 2, (southWest.lat + northEast.lat) / 2]", "return { lng: (southWest.lng + northEast.lng) / 2, lat: (southWest.lat + northEast.lat) / 2 }"]],
    "17-content-blocks.ts": [['{ type: "embed"; embedUrl: string }', "EmbedBlock"], ["embedUrl: url }", 'embed: { url, provider: "youtube" } }'], ["block.embedUrl", "block.embed.url"]],
    "18-select-options.tsx": [["option.label.toLowerCase", "option.label.text.toLowerCase"], ["title={option.label}", "title={option.label.text}"], ["        {option.label}", "        {option.label.text}"], ["selectedId && option", "option"], ['string | Option["label"]', 'Option["label"]']],
    "19-left-to-typescript.ts": [["priceInput.value;", "priceInput.valueAsNumber;"], ["form: { hour: string; minute: string }", "form: { hour: number; minute: number }"]],
    "20-icon-names.ts": [["iconUrl(item.icon)", "iconUrl({ name: item.icon })"], ['iconUrl(direction === "asc" ? "arrow-up" : "arrow-down")', 'iconUrl({ name: direction === "asc" ? "arrow-up" : "arrow-down" })'], ['iconUrl("search", 24)', 'iconUrl({ name: "search", size: 24 })']],
    "21-measure-text.ts": [["return { size: { width, height: lines.length * lineHeight }, lines };", "return { width, height: lines.length * lineHeight, lines };"]],
  };
  it.each(files)("%s", (file) => {
    const abs = path.join(dir, file);
    const text = changes[file]!.reduce((t, [now, then]) => {
      expect(t, `${file} no longer has this`).toContain(now);
      return t.replaceAll(now, then);
    }, read(file));
    const scratch = new Session();
    scratch.setText(abs, text);
    expect(scratch.analyze(abs)).toEqual({ explained: [], errors: 0 });
  });
});
