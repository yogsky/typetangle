// The table component can now sort by more than a click, so it groups what it asks for: `sort` and `paging`.
// Our invoice loader still reads the flat request.

type TableLoader<Row> = (request: {
  sort: { key: keyof Row; direction: "asc" | "desc" };
  paging: { page: number; pageSize: number };
  signal?: AbortSignal;
}) => Promise<Row[]>;

interface Invoice {
  number: string;
  customer: string;
  dueDate: string;
  total: number;
}

export const loadInvoices: TableLoader<Invoice> = async ({ sortKey, direction, page, pageSize, signal }) => {
  const query = new URLSearchParams({ sort: `${sortKey}:${direction}`, page: `${page}`, limit: `${pageSize}` });
  const response = await fetch(`/api/invoices?${query}`, { signal });
  return response.json();
};

export function prefetchInvoices() {
  return loadInvoices({ sortKey: "dueDate", direction: "desc", page: 1, pageSize: 20 });
}
