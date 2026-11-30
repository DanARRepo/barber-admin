import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";

export const shops = sqliteTable("shops", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").unique().notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).default(new Date()),
});

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  shopId: text("shop_id").references(() => shops.id),
  name: text("name").notNull(),
  email: text("email").unique().notNull(),
  pinCode: text("pin_code"),
  role: text("role").notNull(), // 'admin' | 'barber'
  salaryType: text("salary_type"), // 'percentage' | 'fixed'
  salaryValue: real("salary_value"),
});

export const services = sqliteTable("services", {
  id: text("id").primaryKey(),
  shopId: text("shop_id").references(() => shops.id),
  name: text("name").notNull(),
  description: text("description"),
  durationMins: integer("duration_mins"),
  price: real("price").notNull(),
});

export const cutsLog = sqliteTable("cuts_log", {
  id: text("id").primaryKey(),
  shopId: text("shop_id").references(() => shops.id),
  barberId: text("barber_id").references(() => users.id),
  serviceId: text("service_id").references(() => services.id),
  paymentMethod: text("payment_method"), // 'cash' | 'transfer'
  priceCharged: real("price_charged").notNull(),
  barberEarnings: real("barber_earnings").notNull(),
  adminEarnings: real("admin_earnings").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).default(new Date()),
});
