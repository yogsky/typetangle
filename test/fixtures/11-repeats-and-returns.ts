// The same mistake on several lines is one card. Wrong `return` values are explained too.

interface Bounds { x1: number; y1: number; x2: number; y2: number }

export function sceneBounds(): Bounds {
  const corners = [0, 0, 100, 100];
  return corners;
}

declare function track(event: { id: number; source: string }): void;
declare const draft: { id: string; source: string };

export function onSave() {
  track(draft);
}
export function onPublish() {
  track(draft);
}
export function onDelete() {
  track(draft);
}

// `customType` looks like `custom`, but its type differs, so it is not called a rename.
declare const tool: { customType: string; locked: string };
export const active: { custom: { name: string }; locked: boolean } = tool;
