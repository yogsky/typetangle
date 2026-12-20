// Discord/AnswerOverflow report: enum default inside a bigger form schema ("The types of 'input.beverage' are incompatible")
import { useForm } from "@tanstack/react-form";
import { z } from "zod";

const beverageSchema = z.enum(["coffee", "tea", "water"]).default("water");
const peopleSchema = z.object({
  fullName: z.string().min(1),
  email: z.string().email(),
  phone: z.string().optional(),
  address: z.object({ street: z.string(), city: z.string(), zip: z.string().length(5), country: z.enum(["US", "CA", "IL"]).default("US") }),
  beverage: beverageSchema,
  newsletter: z.boolean().default(false),
  tags: z.array(z.string()).default([]),
  age: z.number().int().min(0).default(18),
});
type PeopleFormData = z.infer<typeof peopleSchema>;

export function People() {
  const form = useForm({
    defaultValues: {} as PeopleFormData,
    validators: { onChange: peopleSchema },
    onSubmit: async ({ value }) => { alert(JSON.stringify(value)); },
  });
  return null;
}
