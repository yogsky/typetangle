// Where TypeTangle stays out of the way. These errors are already one plain sentence, or are not about two types.

type Heading = readonly [x: number, y: number];
declare const angle: string;
declare function vector(x: number, y: number): Heading;

export const point = vector(angle, 0); // TS2345: one plain difference, listed in the panel, no hover
export const doubled = angle * 2; // TS2362
export const halved = 2 / angle; // TS2363
export const past = angle > 90; // TS2365
export const flat = angle === 0; // TS2367
export const cast = [1, 0, 0] as Heading; // TS2352
export const extra = vector(1, 2, 3); // TS2554

// Partly explained: an overloaded call is compared with one overload, and says so.
declare function on(name: "resize", options: { width: number; height: number }): void;
declare function on(name: string, options: { width: number; height: number; depth: number }): void;
declare const size: { width: string; height: string };
on("resize", size);
