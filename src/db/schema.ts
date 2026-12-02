import { sqliteTable, text, integer, real, index } from "drizzle-orm/sqlite-core";
import { relations } from "drizzle-orm";

export const shops = sqliteTable("shops", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").unique().notNull(),
  createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
});

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  shopId: text("shop_id").references(() => shops.id),
  name: text("name").notNull(),
  email: text("email").unique().notNull(),
  passwordHash: text("password_hash"), // solo admin
  pinHash: text("pin_hash"), // solo barbero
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

export const cutsLog = sqliteTable(
  "cuts_log",
  {
    id: text("id").primaryKey(),
    shopId: text("shop_id").references(() => shops.id),
    barberId: text("barber_id").references(() => users.id),
    serviceId: text("service_id").references(() => services.id),
    paymentMethod: text("payment_method"), // 'cash' | 'transfer'
    priceCharged: real("price_charged").notNull(),
    barberEarnings: real("barber_earnings").notNull(),
    adminEarnings: real("admin_earnings").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" }).$defaultFn(() => new Date()),
  },
  (table) => ({
    idxCutsShop: index("idx_cuts_shop").on(table.shopId),
    idxCutsBarber: index("idx_cuts_barber").on(table.barberId),
    idxCutsCreated: index("idx_cuts_created").on(table.createdAt),
  })
);

export const shopsRelations = relations(shops, ({ many }) => ({
  users: many(users),
  services: many(services),
  cuts: many(cutsLog),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  shop: one(shops, { fields: [users.shopId], references: [shops.id] }),
  cuts: many(cutsLog),
}));

export const servicesRelations = relations(services, ({ one, many }) => ({
  shop: one(shops, { fields: [services.shopId], references: [shops.id] }),
  cuts: many(cutsLog),
}));

export const cutsLogRelations = relations(cutsLog, ({ one }) => ({
  shop: one(shops, { fields: [cutsLog.shopId], references: [shops.id] }),
  barber: one(users, { fields: [cutsLog.barberId], references: [users.id] }),
  service: one(services, { fields: [cutsLog.serviceId], references: [services.id] }),
}));

export type Shop = typeof shops.$inferSelect;
export type User = typeof users.$inferSelect;
export type Service = typeof services.$inferSelect;
export type Cut = typeof cutsLog.$inferSelect;
