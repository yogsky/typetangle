// The analyzer only needs these few pieces of node:path, on already-absolute virtual paths.
const basename = (p: string) => p.slice(p.lastIndexOf("/") + 1);
const dirname = (p: string) => p.slice(0, p.lastIndexOf("/")) || "/";
const join = (...parts: string[]) => parts.join("/").replace(/\/+/g, "/");
export default { basename, dirname, join, resolve: join, relative: (_from: string, to: string) => to };
