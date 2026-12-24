// The shop API's products changed: images come with alt text, prices are decimal strings, and stock is null for made-to-order items.
import { z } from "zod";

const ProductSchema = z.object({
  title: z.string(),
  image: z.object({ url: z.url(), alt: z.string() }),
  variants: z.array(z.object({ sku: z.string(), price: z.string(), stock: z.number().nullable() })),
});

interface Product {
  title: string;
  image: string;
  variants: { sku: string; price: number; stock: number }[];
}

function ProductCard({ product }: { product: Product }) {
  const { title, image, variants } = product;
  const lowestPrice = Math.min(...variants.map((variant) => variant.price));
  const available = variants.some((variant) => variant.stock > 0);
  return (
    <article>
      <img src={image} alt={title} />
      <h2>{title}</h2>
      <p>{available ? `from $${lowestPrice.toFixed(2)}` : "Sold out"}</p>
    </article>
  );
}

export function ProductPage({ product }: { product: z.infer<typeof ProductSchema> }) {
  return <ProductCard product={product} />;
}
