// A tuple where an object is expected, and the reverse.

interface Bounds { x1: number; y1: number; x2: number; y2: number }

// An array returned where named corners are required.
export function visibleBounds(width: number, height: number): Readonly<Bounds> {
  const corners = [0, 0, width, height];
  return corners;
}

// A whole nested object is missing its properties: four rows under `bounds`.
declare function zoomTo({ bounds, padding }: { bounds: Readonly<Bounds>; padding?: number }): void;
type Corners = readonly [x1: number, y1: number, x2: number, y2: number];
declare const corners: Corners;
zoomTo({ bounds: corners, padding: 8 });

// Labelled tuple elements are found by their label.
interface Resize { handle: string; offset: [x: number, y: number] }
export const shift = (resize: Resize) => resize.offset.x + resize.offset.y;
export const begin = (x: number, y: number): Resize => ({ handle: "se", offset: { x, y } });

// Not explained: destructuring an object as if it were an array.
export function area() {
  const [x1, y1, x2, y2] = visibleBounds(10, 10);
  return (x2 - x1) * (y2 - y1);
}
