import { useState } from "react";

type Role = "admin" | "editor" | "viewer";

interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  address: { street: string; city: string; zip: string };
  settings: { theme: "light" | "dark"; notifications: { email: boolean; push: boolean } };
}

function UserCard({ user, onSelect }: { user: User; onSelect?: (id: number) => void }) {
  const [open, setOpen] = useState(false);
  return <div onClick={() => setOpen(!open)}>{user.name}</div>;
}

const fromApi = {
  id: "42",
  name: "Ada Lovelace",
  email: undefined as string | undefined,
  role: "owner",
  address: { street: "1 Main St", city: "Haifa" },
  settings: { theme: "dark", notifications: { email: true } },
};

export const App = () => <UserCard user={fromApi} />;
