// JSX, with React's own types: a label that used to be a string is now an object.
// Partly explained: attributes are compared, but an object used as a child is left to TypeScript's own message.
import type { ReactNode } from "react";

interface FontInfo {
  id: number;
  text: { label: string; searchTerms: string[] };
}

function FontRow(props: { title?: string; selected: boolean; onHover: (id: number) => void; children: ReactNode }) {
  return <button title={props.title}>{props.children}</button>;
}

export function FontList({ fonts, query }: { fonts: FontInfo[]; query: string }) {
  return fonts
    .filter((font) => font.text.toLowerCase().includes(query)) // moved: `label` is the string now
    .map((font) => (
      <FontRow key={font.id} title={font.text} selected="yes" onHover={(id: string) => console.log(id)}>
        {font.text}
      </FontRow>
    ));
}

// Old entries mixed with new ones: only the string half of the union is wrong.
declare const legacy: string | FontInfo["text"];
export const entry: FontInfo = { id: 1, text: legacy };
