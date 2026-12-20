// Pattern from shadcn/ui#4514 and react-hook-form#9600: schema with transform/default, form typed by z.infer
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";

const schema = z.object({
  email: z.string().email(),
  first_name: z.string(),
  last_name: z.string(),
  age: z.string().transform(Number),
  tags: z.array(z.string()).default([]),
  newsletter: z.boolean().default(false),
});
type FormValues = z.infer<typeof schema>;

export function Signup() {
  const form = useForm<FormValues>({ resolver: zodResolver(schema) });
  return null;
}
