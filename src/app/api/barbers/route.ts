import { NextResponse } from 'next/server';
import { db } from '@/db';
import { users } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import crypto from 'crypto';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const shopId = searchParams.get('shopId') || 'shop-cabelleros-1';

    const list = await db.query.users.findMany({
      where: and(
        eq(users.shopId, shopId),
        eq(users.role, 'barber')
      ),
    });

    return NextResponse.json({ success: true, barbers: list });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Error al obtener barberos" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { shopId = 'shop-cabelleros-1', name, email, pinCode, salaryType, salaryValue } = body;

    if (!name || !pinCode) {
      return NextResponse.json({ error: "Nombre y PIN son requeridos" }, { status: 400 });
    }

    const id = `user-barber-${crypto.randomUUID()}`;
    await db.insert(users).values({
      id,
      shopId,
      name,
      email: email || `${id}@cabelleros.com`,
      pinCode,
      role: 'barber',
      salaryType: salaryType || 'percentage',
      salaryValue: Number(salaryValue) || 50,
    });

    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Error al crear barbero" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const { id, name, pinCode, salaryType, salaryValue } = body;

    if (!id) {
      return NextResponse.json({ error: "ID requerido" }, { status: 400 });
    }

    await db.update(users)
      .set({
        ...(name && { name }),
        ...(pinCode && { pinCode }),
        ...(salaryType && { salaryType }),
        ...(salaryValue !== undefined && { salaryValue: Number(salaryValue) }),
      })
      .where(eq(users.id, id));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Error al actualizar barbero" }, { status: 500 });
  }
}
