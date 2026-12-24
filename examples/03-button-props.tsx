// Version 2 of our design system's Button: "danger" is now "destructive", sizes are "sm" to "lg", `isLoading` is `loading`.
import type { ReactNode } from "react";

interface ButtonProps {
  variant: "primary" | "secondary" | "destructive";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  onClick: () => void;
  children: ReactNode;
}

function Button({ variant, size = "md", loading = false, onClick, children }: ButtonProps) {
  return (
    <button className={`btn btn-${variant} btn-${size}`} disabled={loading} onClick={onClick}>
      {children}
    </button>
  );
}

export function DeleteProjectDialog({ name, deleting, onConfirm }: { name: string; deleting: boolean; onConfirm: () => void }) {
  return (
    <div role="alertdialog">
      <p>Delete {name}? This can't be undone.</p>
      <Button variant="danger" size="large" isLoading={deleting} onClick={onConfirm}>
        Delete project
      </Button>
    </div>
  );
}
