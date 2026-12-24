// TypeScript's own sentence is often clear enough. TypeTangle adds nothing to the hover for the errors in `discountedPrice`.
// They all have one cause: an input's value is a string.

const applyDiscount = (price: number, percent: number) => price * (1 - percent / 100);

export function discountedPrice(priceInput: HTMLInputElement) {
  const price = priceInput.value;
  if (price === 0) return "Free";
  if (price > 1000) return "Ask for a quote";
  const tax = price * 0.2;
  return (applyDiscount(price, 10) + tax).toFixed(2);
}

// An overloaded function has several signatures. TypeTangle compares the call with one of them, and says so.
function scheduleReport(every: "day", at: { hour: number; minute: number }): string;
function scheduleReport(every: "week", at: { weekday: number; hour: number; minute: number }): string;
function scheduleReport(every: "day" | "week", at: { weekday?: number; hour: number; minute: number }) {
  return `${at.minute} ${at.hour} * * ${every === "week" ? at.weekday : "*"}`;
}

export function saveSchedule(form: { hour: string; minute: string }) {
  return scheduleReport("day", form);
}
