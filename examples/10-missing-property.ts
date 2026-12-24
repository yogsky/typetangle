// Missing properties (TS2339): what the type does have, where it is declared, and where else to look.
// All errors about the same type share one card.

interface DragState {
  change: { accumulated: number; instant: number };
  originalValue: number;
  shouldSnap: boolean;
  step: number;
  setValue: (value: number) => void;
}
type DragHandler = (state: DragState) => void;

// Two values moved under `change`. TypeTangle points at similar names, and says they are only similar.
export const onAngleDrag: DragHandler = ({ accumulatedChange, instantChange, originalValue, setValue }) => {
  setValue(originalValue + accumulatedChange + instantChange);
};

// The position is one level further down now: `current.x` really exists.
declare const viewport: { current: { x: number; y: number }; previous: null | { x: number; y: number } };
export function pan(dx: number, dy: number) {
  return { x: viewport.x + dx, y: viewport.y + dy };
}
export const centre = () => viewport.x / 2;

// Only one side of the union has `value`.
type Result = { ok: true; value: string } | { ok: false; error: Error };
export const read = (result: Result) => result.value;
