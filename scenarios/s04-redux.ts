import { createSlice, configureStore, type PayloadAction } from "@reduxjs/toolkit";
interface State { items: { id: number; qty: number; price: number }[]; status: "idle" | "loading" | "failed"; user: { name: string; email: string } | null }
const slice = createSlice({
  name: "cart",
  initialState: { items: [], status: "idle", user: null } as State,
  reducers: { add(state, action: PayloadAction<{ id: number; qty: number; price: number }>) { state.items.push(action.payload); } },
});
export const store = configureStore({
  reducer: { cart: slice.reducer },
  preloadedState: { cart: { items: [{ id: 1 }], status: "done", user: { name: "x" } } },
});
store.dispatch(slice.actions.add({ id: "1", qty: 2 }));
