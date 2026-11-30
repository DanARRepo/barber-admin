import { NextResponse } from 'next/server';
import { db } from '@/db';
import { services } from '@/db/schema';
import { eq } from 'drizzle-orm';
import crypto from 'crypto';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const shopId = searchParams.get('shopId') || 'shop-cabelleros-1';

    const list = await db.query.services.findMany({
      where: eq(services.shopId, shopId),
    });

    return NextResponse.json({ success: true, services: list });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Error al obtener servicios" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { shopId = 'shop-cabelleros-1', name, description, durationMins, price } = body;

    if (!name || !price) {
      return NextResponse.json({ error: "Nombre y precio son requeridos" }, { status: 400 });
    }

    const id = `srv-${crypto.randomUUID()}`;
    await db.insert(services).values({
      id,
      shopId,
      name,
      description: description || "",
      durationMins: Number(durationMins) || 30,
      price: Number(price),
    });

    return NextResponse.json({ success: true, id });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Error al crear servicio" }, { status: 500 });
  }
}
