import { db } from "./index";
import * as schema from "./schema";
import { hashSecret } from "../lib/password";

async function seed() {
  console.log("Seeding database...");

  // 1. Create default shop
  const shopId = "shop-cabelleros-1";
  await db.insert(schema.shops).values({
    id: shopId,
    name: "Barbería Cabelleros",
    slug: "cabelleros",
  }).onConflictDoNothing();

  // 2. Create admin user (credencial por defecto de desarrollo: admin123)
  const adminId = "user-admin-1";
  await db.insert(schema.users).values({
    id: adminId,
    shopId,
    name: "Administrador Principal",
    email: "admin@cabelleros.com",
    passwordHash: hashSecret("admin123"),
    role: "admin",
  }).onConflictDoNothing();

  // 3. Create barbers with hashed PIN
  const barber1Id = "user-barber-1";
  await db.insert(schema.users).values({
    id: barber1Id,
    shopId,
    name: "Carlos El Barbero",
    email: "carlos@cabelleros.com",
    pinHash: hashSecret("1234"),
    role: "barber",
    salaryType: "percentage",
    salaryValue: 50, // 50% split
  }).onConflictDoNothing();

  const barber2Id = "user-barber-2";
  await db.insert(schema.users).values({
    id: barber2Id,
    shopId,
    name: "Mateo El Fino",
    email: "mateo@cabelleros.com",
    pinHash: hashSecret("5678"),
    role: "barber",
    salaryType: "percentage",
    salaryValue: 60, // 60% for barber
  }).onConflictDoNothing();

  // 4. Create services
  const servicesList = [
    { id: "srv-1", shopId, name: "Corte Clásico", description: "Corte tradicional con tijera y máquina", durationMins: 30, price: 25000 },
    { id: "srv-2", shopId, name: "Corte + Barba", description: "Corte completo y arreglo de barba con toalla caliente", durationMins: 45, price: 40000 },
    { id: "srv-3", shopId, name: "Servicio Sencillo", description: "Repaso o recorte rápido", durationMins: 15, price: 15000 },
    { id: "srv-4", shopId, name: "Barba Completa", description: "Diseño y perfilado de barba", durationMins: 20, price: 20000 },
  ];

  for (const srv of servicesList) {
    await db.insert(schema.services).values(srv).onConflictDoNothing();
  }

  console.log("Seeding complete!");
}

seed().catch(console.error);
