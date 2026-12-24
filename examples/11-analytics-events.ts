// The analytics client was upgraded: user ids are strings, and every event says where it came from.

interface AnalyticsEvent {
  name: string;
  userId: string;
  source: "web" | "mobile";
}

const queue: AnalyticsEvent[] = [];
function track(event: AnalyticsEvent) {
  queue.push(event);
}

interface User {
  id: number;
  plan: "free" | "pro";
}

const eventFor = (name: string, user: User) => ({ name, userId: user.id });

export function onSignup(user: User) {
  track(eventFor("signup", user));
}
export function onUpgrade(user: User) {
  user.plan = "pro";
  track(eventFor("upgrade", user));
}
export function onCancel(user: User) {
  user.plan = "free";
  track(eventFor("cancel", user));
}

// Reports take a named range now, where they used to take a [from, to] pair.
interface DateRange {
  from: Date;
  to: Date;
}

export function last30Days(now: Date): DateRange {
  const from = new Date(now);
  from.setDate(from.getDate() - 30);
  return [from, now];
}
