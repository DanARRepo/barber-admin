import { db } from './index';
import { sql } from 'drizzle-orm';

async function init() {
  console.log("Creating tables...");

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS shops (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT UNIQUE NOT NULL,
      created_at INTEGER
    )
  `);

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      shop_id TEXT REFERENCES shops(id),
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      pin_code TEXT,
      role TEXT NOT NULL,
      salary_type TEXT,
      salary_value REAL
    )
  `);

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS services (
      id TEXT PRIMARY KEY,
      shop_id TEXT REFERENCES shops(id),
      name TEXT NOT NULL,
      description TEXT,
      duration_mins INTEGER,
      price REAL NOT NULL
    )
  `);

  await db.run(sql`
    CREATE TABLE IF NOT EXISTS cuts_log (
      id TEXT PRIMARY KEY,
      shop_id TEXT REFERENCES shops(id),
      barber_id TEXT REFERENCES users(id),
      service_id TEXT REFERENCES services(id),
      payment_method TEXT,
      price_charged REAL NOT NULL,
      barber_earnings REAL NOT NULL,
      admin_earnings REAL NOT NULL,
      created_at INTEGER
    )
  `);

  console.log("Tables created successfully!");
}

init().catch(console.error);
