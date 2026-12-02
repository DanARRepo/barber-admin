import { NextResponse } from 'next/server';
import { db } from '@/db';
import { users } from '@/db/schema';
import { eq, and } from 'drizzle-orm';
import crypto from 'crypto';
import { getSession } from '@/lib/session';
import { hashSecret } from '@/lib/password';
import { barberCreateSchema, barberUpdateSchema } from '@/lib/validation';

const SAFE_COLUMNS = {
  id: true,
  shopId: true,
  name: true,
  email: true,
  role: true,
  salaryType: true,
  salaryValue: true,
} as const;

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    String((error as { code: unknown }).code).startsWith('SQLITE_CONSTRAINT')
  );
}

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (session.role !== 'admin') {
      return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
    }

    const list = await db.query.users.findMany({
      where: and(eq(users.shopId, session.shopId), eq(users.role, 'barber')),
      columns: SAFE_COLUMNS,
    });

    return NextResponse.json({ success: true, barbers: list });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error al obtener barberos' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (session.role !== 'admin') {
      return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
    }

    const body = await request.json();
    const parsed = barberCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { name, email, pinCode, salaryType, salaryValue } = parsed.data;
    const id = `user-barber-${crypto.randomUUID()}`;

    await db.insert(users).values({
      id,
      shopId: session.shopId,
      name,
      email: email?.trim() || null,
      pinHash: hashSecret(pinCode),
      role: 'barber',
      salaryType: salaryType || 'percentage',
      salaryValue: salaryValue ?? 50,
    });

    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error(error);
    if (isUniqueViolation(error)) {
      return NextResponse.json({ error: 'Ese correo ya está en uso' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Error al crear barbero' }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (session.role !== 'admin') {
      return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
    }

    const body = await request.json();
    const parsed = barberUpdateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { id, name, email, pinCode, salaryType, salaryValue } = parsed.data;

    await db.update(users)
      .set({
        ...(name && { name }),
        ...(email !== undefined && { email: email?.trim() || null }),
        ...(pinCode && { pinHash: hashSecret(pinCode) }),
        ...(salaryType && { salaryType }),
        ...(salaryValue !== undefined && { salaryValue }),
      })
      .where(and(eq(users.id, id), eq(users.shopId, session.shopId)));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error(error);
    if (isUniqueViolation(error)) {
      return NextResponse.json({ error: 'Ese correo ya está en uso' }, { status: 400 });
    }
    return NextResponse.json({ error: 'Error al actualizar barbero' }, { status: 500 });
  }
}
