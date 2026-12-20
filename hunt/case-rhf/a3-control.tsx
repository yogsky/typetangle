// react-hook-form#8689 / #4965 family: a shared field component typed with a different values shape
import { useForm, type Control } from "react-hook-form";

type Values = { name: string; email: string; items: { sku: string; qty: number }[] };
declare function SharedFields(props: { control: Control<{ name: string; email: string; phone: string }> }): null;

export function Page() {
  const { control } = useForm<Values>();
  return <SharedFields control={control} />;
}
