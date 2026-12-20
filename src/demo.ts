import { virtualProgram, explainAll, formatReport } from "./explain.ts";

const src = `
interface Address { street: string; city: string; zip: string; geo: { lat: number; lng: number } }
interface Item { sku: string; qty: number; price: number; tags: string[] }
interface Order {
  id: number;
  status: "open" | "paid" | "shipped";
  customer: { name: string; email: string; address: Address; phone?: string };
  items: Item[];
  total: number;
  meta: Record<string, string>;
}
declare const apiResponse: {
  id: string;
  status: "open" | "paid" | "refunded";
  customer: { name: string; email?: string; address: { street: string; city: string; geo: { lat: number } } };
  items: { sku: string; qty: number; price: number | undefined }[];
  total: number;
  meta: Record<string, number>;
};
const order: Order = apiResponse;
`;
const { program } = virtualProgram({ "main.ts": src });
for (const e of explainAll(program)) {
  console.log("=== TS says (" + e.code + ") ===\n" + e.native + "\n");
  console.log("=== TypeTangle says ===\n" + formatReport(e) + "\n");
}
