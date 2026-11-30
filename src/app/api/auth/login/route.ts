import { NextResponse } from 'next/server';
import { db } from '@/db';
import { users, shops } from '@/db/schema';
import { eq, and } from 'drizzle-orm';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { type, email, pinCode, shopSlug = "cabelleros" } = body;

    // Find shop
    const shop = await db.query.shops.findFirst({
      where: eq(shops.slug, shopSlug),
    });

    if (!shop) {
      return NextResponse.json({ error: "Barbería no encontrada" }, { status: 404 });
    }

    if (type === 'admin') {
      const admin = await db.query.users.findFirst({
        where: and(
          eq(users.shopId, shop.id),
          eq(users.email, email),
          eq(users.role, 'admin')
        ),
      });

      if (!admin) {
        return NextResponse.json({ error: "Credenciales de administrador inválidas" }, { status: 401 });
      }

      return NextResponse.json({ success: true, user: admin, shop });
    } else if (type === 'barber') {
      const barber = await db.query.users.findFirst({
        where: and(
          eq(users.shopId, shop.id),
          eq(users.pinCode, pinCode),
          eq(users.role, 'barber')
        ),
      });

      if (!barber) {
        return NextResponse.json({ error: "PIN de barbero incorrecto" }, { status: 401 });
      }

      return NextResponse.json({ success: true, user: barber, shop });
    }

    return NextResponse.json({ error: "Tipo de login no válido" }, { status: 400 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Error en el servidor" }, { status: 500 });
  }
}
