import ts from "typescript";
import type { Loc } from "./diff.ts";

/** The type names written in a type, as the checker resolves them: where each is declared, or null when there is nowhere to go. */
export type TypeNames = Record<string, Loc | null>;

const MAX_NODES = 2000;

/** Every name that refers to a type in these types as printed. Property names, however they are spelled, are not in it. */
export function typeNames(checker: ts.TypeChecker, program: ts.Program, types: readonly ts.Type[]): TypeNames | undefined {
  const out: TypeNames = Object.create(null) as TypeNames;
  const from = new Map<string, ts.Symbol>();
  let left = MAX_NODES;
  const visit = (n: ts.Node): void => {
    if (--left < 0) return;
    if (ts.isTypeReferenceNode(n) || ts.isImportTypeNode(n)) {
      const written = ts.isTypeReferenceNode(n) ? n.typeName : n.qualifier;
      const id = written && (ts.isIdentifier(written) ? written : written.right);
      // The node was made by the checker, which leaves on each name the symbol it stands for.
      const symbol = (id as { symbol?: ts.Symbol } | undefined)?.symbol;
      if (id && symbol) {
        const decl = symbol.declarations?.[0];
        const named = decl && ((decl as ts.NamedDeclaration).name ?? decl);
        const sf = decl?.getSourceFile();
        // TypeScript's own library types are types too, but nobody wants to be taken to lib.d.ts.
        const at = named && sf && !program.isSourceFileDefaultLibrary(sf) ? { file: sf.fileName, start: named.getStart(sf), end: named.getEnd() } : null;
        // Two types of one name: still types, but a link could lead to the wrong one.
        out[id.text] = from.has(id.text) && from.get(id.text) !== symbol ? null : at;
        from.set(id.text, from.get(id.text) ?? symbol);
      }
    }
    ts.forEachChild(n, visit);
  };
  for (const t of new Set(types)) {
    const node = checker.typeToTypeNode(t, undefined, ts.NodeBuilderFlags.NoTruncation | ts.NodeBuilderFlags.IgnoreErrors);
    if (node) visit(node);
  }
  return from.size ? out : undefined;
}
