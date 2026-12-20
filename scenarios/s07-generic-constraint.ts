declare function save<T extends { id: number; tags: string[]; owner: { name: string; age: number } }>(x: T): T;
save({ id: "1", owner: { name: "x" } });
declare function pluck<T, K extends keyof T>(o: T, k: K): T[K];
declare const rec: { a: number };
pluck(rec, "b");
