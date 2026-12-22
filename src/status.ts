/** What the status bar and the empty panel say. No VS Code imports: unit-testable. */
export type FileState =
  /** Explanations are on screen. */
  | { kind: "listed"; count: number }
  /** TypeTangle could explain, but each is a single difference TypeScript's own message already states. */
  | { kind: "simple"; count: number }
  /** TypeScript reports errors that are not a comparison of two type shapes. */
  | { kind: "unsupported"; errors: number }
  | { kind: "clean" }
  | { kind: "failed" };

export function fileState(shown: number, explained: number, errors: number): FileState {
  if (shown) return { kind: "listed", count: shown };
  if (explained) return { kind: "simple", count: explained };
  return errors ? { kind: "unsupported", errors } : { kind: "clean" };
}

const s = (n: number) => (n === 1 ? "" : "s");

export function statusText(state: FileState): { text: string; tooltip: string } {
  switch (state.kind) {
    case "listed":
      return { text: `$(search) TypeTangle: ${state.count} explained`, tooltip: "Open the TypeTangle panel" };
    case "simple":
      return {
        text: "$(info) TypeTangle: TS message covers it",
        tooltip: `${state.count} error${s(state.count)} with a single difference, which TypeScript's own message already states. Set typetangle.minDifferences to 1 to show ${state.count === 1 ? "it" : "them"} anyway.`,
      };
    case "unsupported":
      return {
        text: "$(circle-slash) TypeTangle: not explained",
        tooltip: `This file has ${state.errors} TypeScript error${s(state.errors)} that TypeTangle doesn't explain. See the Problems panel.`,
      };
    case "clean":
      return { text: "$(check) TypeTangle", tooltip: "No type errors in this file" };
    case "failed":
      return { text: "$(warning) TypeTangle: check failed", tooltip: "TypeTangle could not analyse this file. See the TypeTangle output channel." };
  }
}

/** The panel's message when it has no cards. Plain text; the file name is added by the panel. */
export function emptyNote(state: FileState): string {
  switch (state.kind) {
    case "simple":
      return "TypeScript's own message already states the difference in";
    case "unsupported":
      return "There are type errors TypeTangle doesn't explain (see Problems) in";
    case "failed":
      return "TypeTangle could not analyse";
    default:
      return "No type errors in";
  }
}
