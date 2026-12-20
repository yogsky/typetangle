import { useForm, type SubmitHandler } from "react-hook-form";
type Values = { name: string; email: string; age: number; address: { street: string; zip: string } };
const onSubmit: SubmitHandler<Values> = (data: { name: string; age: string; address: { street: number } }) => {};
export function Page() {
  const { handleSubmit } = useForm<Values>();
  return <form onSubmit={handleSubmit(onSubmit)} />;
}
