/** "Fix one mismatch": applies the next fix that still applies to the example. */
export const FIXES: [from: string, to: string][] = [
  ["id: z.string(), name", "id: z.number(), name"],
  ["price: z.string()", "price: z.number()"],
  ["stock: z.number().optional()", "stock: z.number()"],
];
export function fixNext(code: string): string | undefined {
  const fix = FIXES.find(([from]) => code.includes(from));
  return fix && code.replace(fix[0], fix[1]);
}
