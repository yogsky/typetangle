type FieldDef =
  | { type: "string"; required?: boolean }
  | { type: "number"; required?: boolean }
  | { type: "ref"; to: EntityDef; required?: boolean }
  | { type: "list"; of: FieldDef; required?: boolean };
type EntityDef = { name: string; fields: { [k: string]: FieldDef } };
type ValueOf<F> = F extends { type: "string" } ? string : F extends { type: "number" } ? number
  : F extends { type: "ref"; to: infer E extends EntityDef } ? EntityOf<E>
  : F extends { type: "list"; of: infer I } ? ValueOf<I>[] : never;
type Req<E extends EntityDef> = { [K in keyof E["fields"] as E["fields"][K] extends { required: true } ? K : never]: ValueOf<E["fields"][K]> };
type Opt<E extends EntityDef> = { [K in keyof E["fields"] as E["fields"][K] extends { required: true } ? never : K]?: ValueOf<E["fields"][K]> };
type EntityOf<E extends EntityDef> = Req<E> & Opt<E>;
declare function defineEntity<const E extends EntityDef>(e: E): { create(v: EntityOf<E>): E["name"] };
const Customer = { name: "Customer", fields: { id: { type: "number", required: true }, email: { type: "string", required: true }, vip: { type: "number" } } } as const;
const Order = defineEntity({ name: "Order", fields: {
  id: { type: "number", required: true },
  total: { type: "number", required: true },
  customer: { type: "ref", to: Customer, required: true },
  lines: { type: "list", of: { type: "ref", to: { name: "Line", fields: { sku: { type: "string", required: true }, qty: { type: "number", required: true } } } }, required: true },
  note: { type: "string" },
} });
Order.create({ id: "1", customer: { id: 7, vip: "yes" }, lines: [{ sku: 5 }], note: 3 });
