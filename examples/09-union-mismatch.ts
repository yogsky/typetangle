// Union mismatches: every member fails the same way, so TypeTangle shows one row that names them all.
// Hover each squiggle, or open the TypeTangle panel.

export type ShortcutName =
  | "copy" | "cut" | "paste" | "selectAll" | "group" | "ungroup" | "duplicate" | "delete"
  | "bringForward" | "sendBackward" | "bringToFront" | "sendToBack" | "alignTop" | "alignBottom"
  | "alignLeft" | "alignRight" | "flipHorizontal" | "flipVertical" | "zoomIn" | "zoomOut"
  | "resetZoom" | "zoomToFit" | "zenMode" | "gridMode" | "viewMode" | "toggleTheme" | "searchMenu";

// The helper used to take a name; it now takes an options object. This call was not updated.
declare function getShortcut(options: { name: ShortcutName; idx?: number }): string;
declare const action: { name: ShortcutName; label: string };
export const hint = getShortcut(action.name);

// Members that fail differently stay apart: two replies have a `string` id, the legacy one a `boolean`.
type Reply =
  | { status: "ok"; id: string }
  | { status: "cached"; id: string }
  | { status: "legacy"; id: boolean };
declare const reply: Reply;
export const saved: { status: string; id: number } = reply;

// Only part of this union fails.
declare const size: "small" | "large" | number | { px: number };
export const width: { px: number } = size;
