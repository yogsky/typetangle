// Function arguments: named by the parameter when it has a name, by its position when it does not.

type CommandId =
  | "copy" | "cut" | "paste" | "undo" | "redo" | "group" | "ungroup" | "duplicate"
  | "delete" | "lock" | "unlock" | "bringForward" | "sendBackward" | "zoomIn" | "zoomOut";

// A destructured parameter has no name of its own, so this is "argument 1".
export function shortcutFor({ id, index = 0 }: { id: CommandId; index?: number }): string {
  return `${id}:${index}`;
}

// The helper used to take the id itself. The same mistake on two lines is one card.
declare const command: { id: CommandId; label: string };
export const inPalette = shortcutFor(command.id);
export const inMenu = shortcutFor(command.id);

// A named parameter, wrong in two places, called twice.
declare function save(entry: { id: number; note: string }): void;
declare const draft: { id: string; note: number };
save(draft);
save(draft);

// One plain difference: TypeScript's own message is enough, so there is no hover. The panel still lists it.
declare function formatPrice(amount: number, currency?: string): string;
declare const order: { total: string };
export const label = formatPrice(order.total);
