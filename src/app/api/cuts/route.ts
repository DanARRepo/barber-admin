import { NextResponse } from 'next/server';
import { db } from '@/db';
import { cutsLog, services, users } from '@/db/schema';
import { eq, and, sql } from 'drizzle-orm';
import crypto from 'crypto';
import { getSession } from '@/lib/session';
import { cutCreateSchema } from '@/lib/validation';

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    // Un barbero solo puede ver sus propios cortes.
    const barberId =
      session.role === 'barber' ? session.userId : searchParams.get('barberId') || undefined;

    const cuts = await db.query.cutsLog.findMany({
      where: and(
        eq(cutsLog.shopId, session.shopId),
        barberId ? eq(cutsLog.barberId, barberId) : undefined
      ),
      with: {
        barber: {
          columns: { id: true, name: true, role: true, salaryType: true, salaryValue: true },
        },
        service: true,
      },
      orderBy: [sql`${cutsLog.createdAt} DESC`],
    });

    return NextResponse.json({ success: true, cuts });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error al obtener cortes' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = cutCreateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Datos inválidos', details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { serviceId, paymentMethod } = parsed.data;
    // El barbero solo puede registrar cortes a su propio nombre.
    const barberId = session.role === 'barber' ? session.userId : parsed.data.barberId;
    if (!barberId) {
      return NextResponse.json({ error: 'Barbero requerido' }, { status: 400 });
    }

    // Get service price (validando que pertenezca al shop de la sesión)
    const service = await db.query.services.findFirst({
      where: eq(services.id, serviceId),
    });

    if (!service || service.shopId !== session.shopId) {
      return NextResponse.json({ error: 'Servicio no encontrado' }, { status: 404 });
    }

    // Get barber agreement (percentage or fixed)
    const barber = await db.query.users.findFirst({
      where: eq(users.id, barberId),
    });

    if (!barber || barber.shopId !== session.shopId) {
      return NextResponse.json({ error: 'Barbero no encontrado' }, { status: 404 });
    }

    const priceCharged = service.price;
    let barberEarnings = 0;
    let adminEarnings = 0;

    if (barber.salaryType === 'percentage') {
      const percentage = (barber.salaryValue ?? 50) / 100;
      barberEarnings = priceCharged * percentage;
      adminEarnings = priceCharged - barberEarnings;
    } else if (barber.salaryType === 'fixed') {
      // Fixed salary doesn't deduct per cut from daily cut log earnings directly, or admin keeps 100% of cut
      barberEarnings = 0;
      adminEarnings = priceCharged;
    } else {
      // Default 50/50 split
      barberEarnings = priceCharged * 0.5;
      adminEarnings = priceCharged * 0.5;
    }

    const id = `cut-${crypto.randomUUID()}`;
    await db.insert(cutsLog).values({
      id,
      shopId: session.shopId,
      barberId,
      serviceId,
      paymentMethod,
      priceCharged,
      barberEarnings,
      adminEarnings,
      createdAt: new Date(),
    });

    return NextResponse.json({ success: true, id, priceCharged, barberEarnings, adminEarnings });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error al registrar el corte' }, { status: 500 });
  }
}
