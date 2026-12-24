// `measureText` used to return `{ width, height }` and now returns `{ size: { width, height } }`. Nothing names the type,
// so every use of the result breaks in its own way. All errors in this file come from that one change.

export const measureText = (text: string, lineHeight: number) => {
  const lines = text.split("\n");
  return { size: { width: Math.max(...lines.map((line) => line.length)) * 8, height: lines.length * lineHeight } };
};

// Read directly, on several lines.
export function place(text: string) {
  const metrics = measureText(text, 20);
  const x = 100 - metrics.width / 2;
  const y = 100 - metrics.height / 2;
  return { x, y, width: metrics.width, height: metrics.height };
}

// Read straight off the call, and taken apart.
export const minimumWidth = (text: string) => measureText(text, 20).width + 10;
export function box(text: string) {
  const { width, height } = measureText(text, 20);
  return width * height;
}

// Passed on to a function that still wants the old shape.
declare function offsetsFor(align: "left" | "center", metrics: { width: number; height: number }): { x: number; y: number };
export const offsets = offsetsFor("center", measureText("Title", 20));

// Spread into a named type: returned from an arrow function, and as one side of a condition.
interface FontFit { text: string; fontSize: number; width: number; height: number }
export function fitText(text: string): FontFit {
  const fit = (fontSize: number): FontFit => {
    return { text, fontSize, ...measureText(text, fontSize) };
  };
  const fitted: FontFit = text === "" ? { text, fontSize: 20, ...measureText("", 20) } : fit(16);
  return fitted;
}
