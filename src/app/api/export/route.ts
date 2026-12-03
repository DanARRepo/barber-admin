import { NextResponse } from 'next/server';
import { db } from '@/db';
import { cutsLog } from '@/db/schema';
import { and, eq, gte, lt, sql } from 'drizzle-orm';
import { getSession } from '@/lib/session';
import { getCurrentReportDate, getReportDateRange, REPORT_TIME_ZONE } from '@/lib/reporting-date';

export async function GET(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
    }
    if (session.role !== 'admin') {
      return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const date = searchParams.get('date') || getCurrentReportDate();
    const range = getReportDateRange(date);
    if (!range) {
      return NextResponse.json({ error: 'Fecha inválida. Usa el formato AAAA-MM-DD.' }, { status: 400 });
    }

    const cuts = await db.query.cutsLog.findMany({
      where: and(
        eq(cutsLog.shopId, session.shopId),
        gte(cutsLog.createdAt, range.start),
        lt(cutsLog.createdAt, range.end)
      ),
      with: {
        barber: { columns: { id: true, name: true } },
        service: true,
      },
      orderBy: [sql`${cutsLog.createdAt} DESC`],
    });

    const csvCell = (value: string) => `"${value.replace(/"/g, '""')}"`;
    const rows = [
      'ID,Fecha,Barbero,Servicio,MetodoPago,Total,GananciaBarbero,GananciaAdmin',
    ];
    for (const cut of cuts) {
      const dateStr = cut.createdAt
        ? new Intl.DateTimeFormat('es-CO', {
            dateStyle: 'short',
            timeStyle: 'short',
            timeZone: REPORT_TIME_ZONE,
          }).format(cut.createdAt)
        : '';
      rows.push(
        [
          csvCell(cut.id),
          csvCell(dateStr),
          csvCell(cut.barber?.name || ''),
          csvCell(cut.service?.name || ''),
          csvCell(cut.paymentMethod || 'cash'),
          cut.priceCharged,
          cut.barberEarnings,
          cut.adminEarnings,
        ].join(',')
      );
    }
    const csv = `\uFEFF${rows.join('\n')}\n`;

    return new NextResponse(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="reporte_cortes_${date}.csv"`,
      },
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error al exportar CSV' }, { status: 500 });
  }
}
