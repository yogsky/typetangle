// The everyday Drizzle error: insert values that don't match a wide table.
import { pgTable, serial, text, integer, boolean, timestamp, jsonb, varchar } from "drizzle-orm/pg-core";
import type { PgDatabase } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 255 }).notNull(),
  name: text("name").notNull(),
  age: integer("age").notNull(),
  active: boolean("active").notNull().default(true),
  plan: text("plan", { enum: ["free", "pro", "team"] }).notNull(),
  settings: jsonb("settings").$type<{ theme: "light" | "dark"; locale: string }>().notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  bio: text("bio"),
});

declare const db: PgDatabase<any>;

export async function createUser() {
  await db.insert(users).values({
    email: "a@b.c",
    age: "31",
    plan: "enterprise",
    settings: { theme: "blue" },
    bio: 5,
  });
}
