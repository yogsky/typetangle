// Users can now sign up with a phone number or as a guest. The zod schema follows the API, the `User` type was written by hand.
import { z } from "zod";

interface User {
  id: string;
  name: string;
  email: string;
  avatarUrl?: string;
  role: "admin" | "member";
  createdAt: Date;
}

const UserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.email().optional(),
  avatarUrl: z.url().nullable(),
  role: z.enum(["admin", "member", "guest"]),
  createdAt: z.iso.datetime(),
});

export async function fetchCurrentUser(): Promise<User> {
  const response = await fetch("/api/me");
  return UserSchema.parse(await response.json());
}
