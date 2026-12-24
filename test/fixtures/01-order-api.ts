// An API response that does not match the Order type your app expects.
// TypeScript names ONE problem. TypeTangle lists all of them.

interface Order {
  id: number;
  status: "open" | "paid" | "shipped";
  customer: {
    name: string;
    email: string;
    address: { street: string; city: string; zip: string; geo: { lat: number; lng: number } };
  };
  items: { sku: string; qty: number; price: number; tags: string[] }[];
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

export const order: Order = apiResponse;
