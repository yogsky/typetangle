// A type was reshaped and its users were not updated: the property is gone, moved inside another, or has a new name.

// The object is written inside the callback type, with generics around it, so it has no name of its own.
type SliderChange<T, K extends keyof T> = (input: {
  delta: { total: number; step: number };
  initial: readonly T[];
  property: K;
  next?: T[K];
  snap: boolean;
  setState: <S extends keyof T>(state: Pick<T, S> | null, done?: () => void) => void;
}) => void;
interface Box { width: number; height: number }

// `totalDelta` is now `delta.total`. The names are alike, which is a hint and not proof.
export const resize: SliderChange<Box, "width"> = ({ totalDelta, stepDelta, initial }) => {
  console.log(totalDelta, stepDelta, initial);
};
export function drag(onChange: SliderChange<Box, "width">, initial: Box[]) {
  onChange({ totalDelta: 4, initial, property: "width", snap: false, setState: () => {} });
}

// A branded point, as geometry libraries use them.
type ScenePoint = { x: number; y: number } & { _brand: "scene-point" };
interface PointerState {
  last: { current: { x: number; y: number } };
  origin: { sceneX: number; sceneY: number };
}
export function start(point: ScenePoint): PointerState {
  return { last: point, origin: point };
}
declare function distance(from: { x: number; y: number }, to: ScenePoint): number;
export function move(pointer: PointerState, point: ScenePoint) {
  const dx = point.x - pointer.last.x; // moved into `current`
  const dy = point.y - pointer.last.y;
  pointer.last.x = point.x;
  const far = distance(pointer.last, point) > 10;
  return [dx, dy, far, pointer.origin.x, pointer.origin.y]; // nothing called `x` in there any more
}

// The result of a function, used in several places. No type is named anywhere.
const measure = (text: string) => ({ size: { width: text.length * 8, height: 16 } });
interface Fit { width: number; height: number; text: string }
export function fit(text: string, previous: Fit | undefined): Fit {
  const measured = measure(text);
  const area = measured.width * measured.height;
  const fitted: Fit = previous ?? { ...measured, text };
  return area > 0 ? fitted : { ...measure(text), text };
}
