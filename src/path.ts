/**
 * The paths the comparison builds (`onChange(event).items[0].id`), read back as steps. `(event)` is a parameter of the
 * function before it and `()` is what it returns; neither is a call the code makes, and nothing shown should look like one.
 */
export interface Step {
  kind: "prop" | "index" | "any" | "generic" | "param" | "return";
  text: string;
  /** Where the step starts in the path. */
  at: number;
}

export const PLAIN_ID = /^[A-Za-z_$][\w$]*$/;
export const join = (path: string, name: string) =>
  PLAIN_ID.test(name) ? (path ? `${path}.${name}` : name) : `${path}[${JSON.stringify(name)}]`;

/** Index just past the bracket that closes the one at `from`; quoted keys may contain anything. */
function close(path: string, from: number): number {
  const pairs: Record<string, string> = { "[": "]", "(": ")", "<": ">" };
  const open = path[from]!;
  let depth = 0;
  let quote = false;
  for (let k = from; k < path.length; k++) {
    const ch = path[k]!;
    if (quote) {
      if (ch === "\\") k++;
      else if (ch === '"') quote = false;
    } else if (ch === '"') quote = true;
    else if (ch === open) depth++;
    else if (ch === pairs[open] && --depth === 0) return k + 1;
  }
  return path.length;
}

export function steps(path: string): Step[] {
  const out: Step[] = [];
  for (let k = 0; k < path.length; ) {
    const ch = path[k]!;
    if (ch === ".") {
      k++;
      continue;
    }
    if ("[(<".includes(ch)) {
      const end = close(path, k);
      const text = path.slice(k, end);
      const inner = text.slice(1, -1);
      out.push({ kind: ch === "<" ? "generic" : ch === "(" ? (inner ? "param" : "return") : /^\d+$/.test(inner) ? "index" : inner.startsWith('"') ? "prop" : "any", text: ch === "(" ? inner : text, at: k });
      k = end;
      continue;
    }
    let end = k;
    while (end < path.length && !".[(<".includes(path[end]!)) end++;
    out.push({ kind: "prop", text: path.slice(k, end), at: k });
    k = end;
  }
  return out;
}

const NESTED = " › ";

/** `onChange(event).id` -> `onChange › event.id`, `load()` -> `load › return value`. Paths without functions stay as they are. */
export function readable(path: string): string {
  let out = "";
  for (const s of steps(path)) {
    if (s.kind === "param") {
      const unnamed = /^__(\d+)$/.exec(s.text); // a destructured parameter has no name
      out += (out && NESTED) + (unnamed ? `parameter ${+unnamed[1]! + 1}` : s.text);
    } else if (s.kind === "return") out += `${out && NESTED}return value`;
    else if (s.kind === "prop" && !s.text.startsWith("[")) out += (out && ".") + s.text;
    else out += s.text;
  }
  return out;
}

/** The outermost function a path goes into: `form.onChange` for `form.onChange(event).id`. Undefined when it enters none. */
export function functionOf(path: string): string | undefined {
  const call = steps(path).find((s) => s.kind === "param" || s.kind === "return");
  return call && path.slice(0, call.at);
}

/** Splits a readable path before its last name, for muting what leads up to it. */
export function splitLabel(label: string): [lead: string, leaf: string] {
  let depth = 0;
  for (let k = label.length - 1; k > 0; k--) {
    const ch = label[k]!;
    if ("])>".includes(ch)) depth++;
    else if ("[(<".includes(ch)) depth--;
    else if (depth === 0 && (ch === "." || ch === "›")) {
      const cut = ch === "›" ? k + 2 : k + 1;
      return [label.slice(0, cut), label.slice(cut)];
    }
  }
  return ["", label];
}
