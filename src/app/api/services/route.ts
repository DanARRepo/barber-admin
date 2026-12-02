import { NextResponse } from 'next/server';
import { db } from '@/db';
import { services } from '@/db/schema';
import { eq } from 'drizzle-orm';
import crypto from 'crypto';
import { getSession } from '@/lib/session';
import { serviceCreateSchema } from '@/lib/validation';

export async function GET() {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const list = await db.query.services.findMany({
      where: eq(services.shopId, session.shopId),
    });

    return NextResponse.json({ success: true, services: list });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error al obtener servicios' }, { status: 500 });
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
    const parsed = serviceCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { name, description, durationMins, price } = parsed.data;
    const id = `srv-${crypto.randomUUID()}`;

    await db.insert(services).values({
      id,
      shopId: session.shopId,
      name,
      description: description || '',
      durationMins: durationMins ?? 30,
      price,
    });

    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error al crear servicio' }, { status: 500 });
  }
}
