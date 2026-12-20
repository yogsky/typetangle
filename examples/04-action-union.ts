// A 12-member action union: TypeScript's message is about the union, TypeTangle picks the member you meant.
type Item = { id: number; name: string; qty: number };
type Action =
  | { type: "item/add"; payload: Item }
  | { type: "item/update"; payload: { id: number; patch: Partial<Item> } }
  | { type: "item/remove"; payload: { id: number } }
  | { type: "cart/clear" }
  | { type: "cart/coupon"; payload: { code: string; percent: number } }
  | { type: "user/login"; payload: { email: string; token: string; roles: ("admin" | "user")[] } }
  | { type: "user/logout" }
  | { type: "ui/theme"; payload: "light" | "dark" }
  | { type: "ui/toast"; payload: { text: string; level: "info" | "error" } }
  | { type: "sync/start"; payload: { at: number } }
  | { type: "sync/fail"; payload: { error: { code: number; message: string } } }
  | { type: "sync/done"; payload: { items: Item[]; at: number } };

declare function dispatch(action: Action): void;

dispatch({ type: "item/update", payload: { id: "1", patch: { name: 1, qty: "2" } } });
dispatch({ type: "user/login", payload: { email: "a@b.c", roles: ["root"] } });
