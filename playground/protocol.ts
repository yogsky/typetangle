export interface Request { id: number; code: string }
export interface Diagnostic { line: number; code: number; message: string }
export type Response =
  | { type: "ready"; tsVersion: string }
  | { type: "result"; id: number; diagnostics: Diagnostic[]; panel: string | undefined; differences: number; quietInEditor: boolean; note: string }
  | { type: "error"; id: number; message: string };
