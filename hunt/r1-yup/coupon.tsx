// resolvers#648 "coupon" comment: same schema works with zod, fails with yup 1.x
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";

const schema = yup.object({
  haveACoupon: yup.boolean(),
  coupon: yup.string().required(""),
});
type Values = { haveACoupon: boolean; coupon: string };

export function Form() {
  const form = useForm<Values>({ resolver: yupResolver(schema) });
  return <form onSubmit={form.handleSubmit(() => {})} />;
}
