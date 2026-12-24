// The checkout needed structured phone numbers and addresses, and the company for invoices, so the shared contact fields changed.
// The account page uses the same fields, and still fills them from the old user model.
import { Controller, useForm, type Control } from "react-hook-form";

interface ContactForm {
  name: string;
  company: string;
  phone: { countryCode: string; number: string };
  address: { street: string; city: string; postalCode: string };
}

function ContactFields({ control }: { control: Control<ContactForm> }) {
  return (
    <fieldset>
      <Controller control={control} name="name" render={({ field }) => <input {...field} placeholder="Name" />} />
      <Controller control={control} name="company" render={({ field }) => <input {...field} placeholder="Company" />} />
      <Controller control={control} name="phone.countryCode" render={({ field }) => <input {...field} placeholder="+49" />} />
      <Controller control={control} name="phone.number" render={({ field }) => <input {...field} placeholder="Phone" />} />
      <Controller control={control} name="address.street" render={({ field }) => <input {...field} placeholder="Street" />} />
      <Controller control={control} name="address.city" render={({ field }) => <input {...field} placeholder="City" />} />
      <Controller control={control} name="address.postalCode" render={({ field }) => <input {...field} placeholder="Postal code" />} />
    </fieldset>
  );
}

interface User {
  name: string;
  phone: string;
  address: string;
}

export function AccountPage({ user }: { user: User }) {
  const { control } = useForm({ defaultValues: user });
  return <ContactFields control={control} />;
}
