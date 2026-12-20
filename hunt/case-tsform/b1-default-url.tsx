// TanStack/form#1957: zod v4 schema with .default(), z.infer as defaultValues, schema as onChange validator
import { useForm } from "@tanstack/react-form";
import { z } from "zod";

const schema = z.object({ url: z.string().url().default("https://countries.trevorblades.com/graphql") });
type FormData = z.infer<typeof schema>;

export function Settings() {
  const form = useForm({
    defaultValues: { url: "https://countries.trevorblades.com/graphql" } as FormData,
    validators: { onChange: schema },
  });
  return null;
}
