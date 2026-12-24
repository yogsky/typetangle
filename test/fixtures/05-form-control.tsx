// react-hook-form: TypeScript prints ~60 lines of Control internals. TypeTangle names the field values that differ.
import { useForm, type Control } from "react-hook-form";

interface ProfileForm {
  name: string;
  email: string;
  address: { street: string; zip: number };
  tags: string[];
}

declare function AddressFields(props: { control: Control<ProfileForm> }): null;

export function Wrong() {
  const { control } = useForm<{ name: string; email: number }>();
  return <AddressFields control={control} />;
}
