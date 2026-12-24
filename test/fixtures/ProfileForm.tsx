import { useForm, type Control } from "react-hook-form";

interface ProfileForm {
  name: string;
  email: string;
  phone: string;
  address: { street: string; city: string; zip: number };
  tags: string[];
  newsletter: boolean;
}

declare function AddressFields(props: { control: Control<ProfileForm> }): null;

export function ProfilePage() {
  const { control } = useForm<{ name: string; email: number; phone: number }>();
  return <AddressFields control={control} />;
}
