// Orders API v2: guests can check out without an email, orders can be refunded, and amounts are decimal strings.
// The order history still works with the v1 model.

interface Order {
  id: string;
  status: "pending" | "paid" | "shipped";
  customer: { name: string; email: string };
  items: { sku: string; quantity: number; unitPrice: number }[];
  total: number;
}

interface OrderResponse {
  id: string;
  status: "pending" | "paid" | "shipped" | "refunded";
  customer: { name: string; email?: string };
  items: { sku: string; quantity: number; unitPrice: string }[];
  total: string;
}

async function fetchOrder(orderId: string): Promise<OrderResponse> {
  const response = await fetch(`/api/v2/orders/${orderId}`);
  return response.json();
}

const recentOrders: Order[] = [];

export async function openOrder(orderId: string) {
  const order = await fetchOrder(orderId);
  recentOrders.unshift(order);
}

export const amountSpent = () => recentOrders.reduce((sum, order) => sum + order.total, 0);
