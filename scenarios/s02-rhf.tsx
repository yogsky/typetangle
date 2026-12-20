import { useForm, type Control, type SubmitHandler } from "react-hook-form";
interface FormValues { name: string; email: string; address: { street: string; zip: number }; tags: string[] }
declare function Field(props: { control: Control<FormValues>; name: keyof FormValues }): null;
export function Other() {
  const { control } = useForm<{ name: string; email: number }>();
  return <Field control={control} name="name" />;
}
export const onSubmit: SubmitHandler<FormValues> = (data: { name: number }) => {};
