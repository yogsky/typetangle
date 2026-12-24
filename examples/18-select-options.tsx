// The select's options were plain strings. For translations, `label` became an object with the text and its language.
import type { ReactNode } from "react";

interface Option {
  id: number;
  label: { text: string; lang: string };
}

interface OptionRowProps {
  title?: string;
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
}

function OptionRow({ title, selected, onSelect, children }: OptionRowProps) {
  return (
    <li title={title} aria-selected={selected} onClick={onSelect}>
      {children}
    </li>
  );
}

interface OptionListProps {
  options: Option[];
  query: string;
  selectedId?: number;
  onChange: (id: number) => void;
}

export function OptionList({ options, query, selectedId, onChange }: OptionListProps) {
  return options
    .filter((option) => option.label.toLowerCase().includes(query))
    .map((option) => (
      <OptionRow
        key={option.id}
        title={option.label}
        selected={selectedId && option.id === selectedId}
        onSelect={() => onChange(option.id)}
      >
        {option.label}
      </OptionRow>
    ));
}

/** Recently used options are remembered in the browser, some of them from before the change. */
export function restoreOption(id: number, label: string | Option["label"]): Option {
  return { id, label };
}
