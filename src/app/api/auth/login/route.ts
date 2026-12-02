import { NextResponse } from 'next/server';
import { db } from '@/db';
import { users, shops } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import { verifySecret } from '@/lib/password';
import { createSession } from '@/lib/session';
import { loginSchema } from '@/lib/validation';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const data = parsed.data;

    // Find shop
    const shop = await db.query.shops.findFirst({
      where: eq(shops.slug, data.shopSlug),
    });

    if (!shop) {
      return NextResponse.json({ error: 'Barbería no encontrada' }, { status: 404 });
    }

    if (data.type === 'admin') {
      const admin = await db.query.users.findFirst({
        where: and(
          eq(users.shopId, shop.id),
          eq(users.email, data.email),
          eq(users.role, 'admin')
        ),
      });

      if (!admin || !admin.passwordHash || !verifySecret(data.password, admin.passwordHash)) {
        return NextResponse.json({ error: 'Credenciales de administrador inválidas' }, { status: 401 });
      }

      await createSession({ userId: admin.id, shopId: shop.id, role: 'admin', name: admin.name });
      return NextResponse.json({
        success: true,
        user: { id: admin.id, name: admin.name, role: admin.role },
        shop,
      });
    }

    // type === 'barber': los PIN se guardan con hash, por lo que se verifica contra cada barbero del shop.
    const barbers = await db.query.users.findMany({
      where: and(eq(users.shopId, shop.id), eq(users.role, 'barber')),
    });
    const barber = barbers.find((b) => b.pinHash && verifySecret(data.pinCode, b.pinHash));

    if (!barber) {
      return NextResponse.json({ error: 'PIN de barbero incorrecto' }, { status: 401 });
    }

    await createSession({ userId: barber.id, shopId: shop.id, role: 'barber', name: barber.name });
    return NextResponse.json({
      success: true,
      user: { id: barber.id, name: barber.name, role: barber.role },
      shop,
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error en el servidor' }, { status: 500 });
  }
}
