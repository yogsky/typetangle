import { z } from "zod";

// What the API schema says
const ProductSchema = z.object({
  title: z.string(),
  author: z.object({ id: z.string(), name: z.string() }),
  variants: z.array(
    z.object({ sku: z.string(), price: z.string(), stock: z.number().optional() }),
  ),
});

// What the form expects
type Product = {
  title: string;
  author: { id: number; name: string };
  variants: { sku: string; price: number; stock: number }[];
};

function ProductForm({ initial }: { initial: Product }) {
  return <h1>{initial.title}</h1>;
}

export function Page({ data }: { data: z.infer<typeof ProductSchema> }) {
  return <ProductForm initial={data} />;
}
