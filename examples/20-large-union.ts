// A 51-member union passed where an object is now required. Every member fails for the same reason, so it is one row:
// the hover gives the count, the panel and the report name all 51.

export type MenuAction =
  | "openFile" | "newWindow" | "closeWindow" | "save" | "saveAs" | "revert" | "print" | "export"
  | "undo" | "redo" | "cut" | "copy" | "paste" | "pasteStyles" | "selectAll" | "deselect"
  | "find" | "findNext" | "replace" | "group" | "ungroup" | "duplicate" | "delete" | "lock"
  | "unlock" | "hide" | "showHidden" | "bringToFront" | "bringForward" | "sendBackward" | "sendToBack" | "alignLeft"
  | "alignRight" | "alignTop" | "alignBottom" | "distribute" | "flipHorizontal" | "flipVertical" | "rotate" | "zoomIn"
  | "zoomOut" | "zoomReset" | "zoomToFit" | "toggleGrid" | "toggleRulers" | "toggleTheme" | "presentation" | "openHelp"
  | "openSettings" | "quickSwitch" | "signOut";

// Used to be `keysFor(name, index)`. Destructured, so the parameter has no name to show.
export function keysFor({ name, index = 0 }: { name: MenuAction; index?: number }): string {
  return `${name}:${index}`;
}

// The whole union, on two lines.
declare const item: { name: MenuAction; label: string };
export const inMenu = keysFor(item.name);
export const inPalette = keysFor(item.name);

// Four of the names, written out: a union with no name of its own.
declare const zoom: "zoomIn" | "zoomOut" | "zoomReset" | "zoomToFit";
export const inToolbar = keysFor(zoom);

// One name: a single plain difference, so there is no hover.
export const inHelp = keysFor("openHelp");
export const inFooter = keysFor("openHelp");

// Not explained: this call also passes too many arguments, and TypeScript reports only that.
export const second = keysFor("undo", 1);
