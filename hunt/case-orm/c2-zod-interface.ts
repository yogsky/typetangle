// colinhacks/zod#372 / #2807: "How to use a Zod schema with an existing TypeScript interface?"
import { z } from "zod";

interface Address { street: string; city: string; zip: string; geo: { lat: number; lng: number } }
interface Customer {
  id: string;
  name: string;
  email: string;
  age: number;
  address: Address;
  tags: string[];
  plan: "free" | "pro";
  createdAt: Date;
}

export const customerSchema: z.ZodType<Customer> = z.object({
  id: z.string().uuid(),
  name: z.string(),
  email: z.string().email().optional(),
  age: z.string(),
  address: z.object({ street: z.string(), city: z.string(), geo: z.object({ lat: z.number() }) }),
  tags: z.array(z.number()),
  plan: z.enum(["free", "pro", "enterprise"]),
  createdAt: z.string(),
});
