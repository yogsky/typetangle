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

/** The status bar speaks up only when there is something to open or something broke. Every other state is in `languageStatus`. */
export function statusText(state: FileState, onError = false): { text: string; tooltip: string } | undefined {
  // A tall TypeScript message can push everything else out of the hover; this stays in view and says where to go.
  if (onError && state.kind === "listed") return { text: "$(search) TypeTangle: Open comparison", tooltip: "Open the comparison for the error under the cursor" };
  if (state.kind === "listed") return { text: `$(search) TypeTangle: ${state.count} error${s(state.count)} explained`, tooltip: "Open comparison" };
  if (state.kind === "failed") return { text: "$(warning) TypeTangle: check failed", tooltip: "TypeTangle could not analyse this file. See the TypeTangle output channel." };
  return undefined;
}

/** The entry in VS Code's language status menu (the `{}` beside "TypeScript"): always there, so quiet never looks broken. */
export function languageStatus(state: FileState): { text: string; detail: string; action: "open" | "example" } {
  const on = "TypeTangle is on";
  switch (state.kind) {
    case "listed":
      return { text: on, detail: `${state.count} error${s(state.count)} explained`, action: "open" };
    case "simple":
      return { text: on, detail: `TypeScript's message is enough for ${state.count === 1 ? "the error" : `the ${state.count} errors`} here`, action: "example" };
    case "unsupported":
      return { text: on, detail: `${state.errors} error${s(state.errors)} here TypeTangle doesn't explain`, action: "example" };
    case "clean":
      return { text: on, detail: "No type errors in this file", action: "example" };
    case "failed":
      return { text: "TypeTangle: check failed", detail: "See the TypeTangle output channel", action: "example" };
  }
}

/** The panel's message when it has no cards. Plain text; the file name is added by the panel. */
export function emptyNote(state: FileState): string {
  switch (state.kind) {
    case "simple":
      return "Nothing to add to TypeScript's messages in";
    case "unsupported":
      return "There are type errors TypeTangle doesn't explain (see Problems) in";
    case "failed":
      return "TypeTangle could not analyse";
    default:
      return "No type errors in";
  }
}
