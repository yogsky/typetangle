// The cart now shows the discount, so "coupon/applied" carries the whole coupon. The form still sends only its code.
// The quantity field has the other classic: an input's value is a string.
import { useReducer } from "react";

interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
}

interface Coupon {
  code: string;
  percentOff: number;
}

interface Cart {
  items: CartItem[];
  coupon?: Coupon;
}

type CartAction =
  | { type: "item/removed"; itemId: string }
  | { type: "quantity/changed"; itemId: string; quantity: number }
  | { type: "coupon/applied"; coupon: Coupon };

function cartReducer(cart: Cart, action: CartAction): Cart {
  switch (action.type) {
    case "item/removed":
      return { ...cart, items: cart.items.filter((item) => item.id !== action.itemId) };
    case "quantity/changed":
      return { ...cart, items: cart.items.map((item) => (item.id === action.itemId ? { ...item, quantity: action.quantity } : item)) };
    case "coupon/applied":
      return { ...cart, coupon: action.coupon };
  }
}

export function CartPage({ items }: { items: CartItem[] }) {
  const [cart, dispatch] = useReducer(cartReducer, { items });

  return (
    <form action={(form) => dispatch({ type: "coupon/applied", code: String(form.get("coupon")) })}>
      {cart.items.map((item) => (
        <label key={item.id}>
          {item.name}
          <input
            type="number"
            value={item.quantity}
            onChange={(event) => dispatch({ type: "quantity/changed", itemId: item.id, quantity: event.target.value })}
          />
          <button type="button" onClick={() => dispatch({ type: "item/removed", itemId: item.id })}>
            Remove
          </button>
        </label>
      ))}
      <input name="coupon" placeholder="Coupon code" />
      <button>Apply</button>
    </form>
  );
}
