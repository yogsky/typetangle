// shadcn <Form {...form}> where the form's values are not the ones the provider is typed with
import { useForm, FormProvider, type UseFormReturn } from "react-hook-form";

type Profile = { email: string; first_name: string; last_name: string; address: { street: string; zip: string } };
type Short = { email: string; first_name: string; last_name: string };

declare function ProfileForm(props: { form: UseFormReturn<Profile> }): null;

export function Page() {
  const form = useForm<Short>();
  return <ProfileForm form={form} />;
}
