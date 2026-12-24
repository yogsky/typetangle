/** The "Try an example" file: no imports, five real differences behind one squiggle. */
export const EXAMPLE_FILE = "typetangle-example.ts";
export const EXAMPLE_SOURCE = `// TypeTangle example. Hover the red squiggle under \`data\` near the end, then fix a line and watch the list shrink.
// This is a scratch copy kept by the extension, not part of your project.

// What the API returns
interface ApiProduct {
  title: string;
  author: { id: string; name: string };
  variants: { sku: string; price: string; stock?: number }[];
}

// What the form expects
interface Product {
  title: string;
  publishedAt: string;
  author: { id: number; name: string; email: string };
  variants: { sku: string; price: number; stock: number }[];
}

function renderProductForm(initial: Product) {
  return \`\${initial.title} by \${initial.author.name}\`;
}

export function editProduct(data: ApiProduct) {
  return renderProductForm(data);
}
`;
