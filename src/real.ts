import { virtualProgram, explainAll, formatReport } from "./explain.ts";

const src = `
import { useState, type ComponentProps, type CSSProperties } from "react";

interface User { id: number; name: string; email: string; settings: { theme: "light" | "dark"; notifications: { email: boolean; push: boolean } } }

export function A() {
  const [user, setUser] = useState<User | null>(null);
  setUser({ id: "7", name: "x", settings: { theme: "blue", notifications: { email: true } } });
  return <button type="foo" onClick="go" style={{ colour: "red", width: {} }} disabled="yes" />;
}

const input: ComponentProps<"input"> = { value: 3, onChange: (e: number) => {}, style: { margin: [] as number[] } as CSSProperties };
`;
const t0 = performance.now();
const { program } = virtualProgram({ "real.tsx": src });
const found = explainAll(program);
const t1 = performance.now();
console.log(`program+explain: ${(t1 - t0).toFixed(0)}ms for ${found.length} errors\n`);
for (const e of found) {
  console.log(`--- ${e.file}:${e.line}  TS ${e.code} ---`);
  console.log(e.native.split("\n").slice(0, 6).join("\n"));
  console.log("\n" + formatReport(e) + "\n");
}
