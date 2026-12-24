// z.infer<typeof Schema> versus the shape your backend really returns.
import { z } from "zod";

const UserSchema = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string().email(),
  address: z.object({ street: z.string(), zip: z.string(), geo: z.object({ lat: z.number(), lng: z.number() }) }),
  roles: z.array(z.enum(["admin", "user"])),
  createdAt: z.date(),
});
type User = z.infer<typeof UserSchema>;

declare const apiUser: {
  id: string;
  name: string;
  email?: string;
  address: { street: string; geo: { lat: number } };
  roles: string[];
  createdAt: string;
};

export const user: User = apiUser;
