// A union target has several ways to be right. TypeTangle compares with the closest variant and says which one that is.

type ToolName = "select" | "rectangle" | "arrow" | "text" | "image";
type ToolUpdate = ({ type: ToolName; custom?: null } | { type: "custom"; custom: { name: string } }) & {
  locked?: boolean;
  fromSelection?: boolean;
};
declare function setTool(state: { active: string }, data: ToolUpdate): void;

// `customType` was replaced by `custom`, and its type changed too, so this is a lookalike and not a rename.
type StoredTool = { type: ToolName; customType: null } | { type: "custom"; customType: string };
declare const stored: StoredTool & { locked: boolean };
declare const state: { active: string };

setTool(state, stored);
setTool(state, { type: "custom", customType: "laser" });

export const nameOf = (tool: Extract<ToolUpdate, { type: "custom" }>) => tool.customType;

// The other way round: only some of the values a variable can hold are wrong.
declare const status: "open" | "paid" | "refunded";
export const invoice: { status: "open" | "paid"; total: number } = { status, total: "12" };
