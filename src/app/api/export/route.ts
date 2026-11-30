import { NextResponse } from 'next/server';
import { db } from '@/db';
import { cutsLog } from '@/db/schema';
import { eq, sql } from 'drizzle-orm';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const shopId = searchParams.get('shopId') || 'shop-cabelleros-1';

    const cuts = await db.query.cutsLog.findMany({
      where: eq(cutsLog.shopId, shopId),
      with: {
        barber: true,
        service: true,
      },
      orderBy: [sql`${cutsLog.createdAt} DESC`],
    });

    let csv = "ID,Fecha,Barbero,Servicio,MetodoPago,Total,GananciaBarbero,GananciaAdmin\n";
    for (const cut of cuts) {
      const dateStr = cut.createdAt ? new Date(cut.createdAt).toLocaleString() : "";
      csv += `"${cut.id}","${dateStr}","${cut.barber?.name || ''}","${cut.service?.name || ''}","${cut.paymentMethod || 'cash'}",${cut.priceCharged},${cut.barberEarnings},${cut.adminEarnings}\n`;
    }

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="reporte_cortes_cabelleros.csv"',
      },
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Error al exportar CSV" }, { status: 500 });
  }
}
