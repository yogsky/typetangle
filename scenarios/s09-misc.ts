type UserId = string & { readonly __brand: "UserId" };
declare function load(id: UserId): void;
load("abc");
type Route = `/users/${number}/posts/${string}`;
export const r: Route = "/users/abc/posts/1";
interface AppConfig { port: number; db: { host: string; pool: { min: number; max: number } }; features: { [k: string]: boolean } }
export const cfg = { port: "80", db: { host: "h", pool: { min: 1 } }, features: { a: true, b: "yes" } } satisfies AppConfig;
interface User { id: number; name: string }
export async function getUsers(): Promise<{ data: User[]; total: number }> {
  return { data: [{ id: "1", name: "a" }], total: "2" };
}
