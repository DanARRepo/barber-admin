import { NextResponse } from 'next/server';
import { db } from '@/db';
import { cutsLog, services, users } from '@/db/schema';
import { eq, and, gte, sql } from 'drizzle-orm';
import crypto from 'crypto';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const shopId = searchParams.get('shopId') || 'shop-cabelleros-1';
    const barberId = searchParams.get('barberId');

    // Fetch cuts with service and barber details
    const cuts = await db.query.cutsLog.findMany({
      where: and(
        eq(cutsLog.shopId, shopId),
        barberId ? eq(cutsLog.barberId, barberId) : undefined
      ),
      with: {
        barber: true,
        service: true,
      },
      orderBy: [sql`${cutsLog.createdAt} DESC`],
    });

    return NextResponse.json({ success: true, cuts });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Error al obtener cortes" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { shopId = 'shop-cabelleros-1', barberId, serviceId, paymentMethod = 'cash' } = body;

    if (!barberId || !serviceId) {
      return NextResponse.json({ error: "Barbero y servicio son requeridos" }, { status: 400 });
    }

    // Get service price
    const service = await db.query.services.findFirst({
      where: eq(services.id, serviceId),
    });

    if (!service) {
      return NextResponse.json({ error: "Servicio no encontrado" }, { status: 404 });
    }

    // Get barber agreement (percentage or fixed)
    const barber = await db.query.users.findFirst({
      where: eq(users.id, barberId),
    });

    if (!barber) {
      return NextResponse.json({ error: "Barbero no encontrado" }, { status: 404 });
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
      shopId,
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
    return NextResponse.json({ error: "Error al registrar el corte" }, { status: 500 });
  }
}
