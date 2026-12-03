import { NextResponse } from 'next/server';
import { and, eq, gte, lt } from 'drizzle-orm';
import { db } from '@/db';
import { cutsLog } from '@/db/schema';
import { getSession } from '@/lib/session';
import { getCurrentReportDate, getReportDateRange } from '@/lib/reporting-date';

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
      },
    });

    const totals = {
      cuts: cuts.length,
      charged: 0,
      barberEarnings: 0,
      shopGrossEarnings: 0,
    };
    const paymentMethods = {
      cash: { cuts: 0, amount: 0 },
      transfer: { cuts: 0, amount: 0 },
    };
    const barbers = new Map<
      string,
      {
        id: string;
        name: string;
        cuts: number;
        charged: number;
        barberEarnings: number;
        shopGrossEarnings: number;
      }
    >();

    for (const cut of cuts) {
      totals.charged += cut.priceCharged;
      totals.barberEarnings += cut.barberEarnings;
      totals.shopGrossEarnings += cut.adminEarnings;

      // Older rows without a payment method are treated as cash, matching the CSV export.
      const method = cut.paymentMethod === 'transfer' ? 'transfer' : 'cash';
      paymentMethods[method].cuts += 1;
      paymentMethods[method].amount += cut.priceCharged;

      const barberId = cut.barber?.id || cut.barberId || 'unknown';
      const barber = barbers.get(barberId) || {
        id: barberId,
        name: cut.barber?.name || 'Barbero sin identificar',
        cuts: 0,
        charged: 0,
        barberEarnings: 0,
        shopGrossEarnings: 0,
      };
      barber.cuts += 1;
      barber.charged += cut.priceCharged;
      barber.barberEarnings += cut.barberEarnings;
      barber.shopGrossEarnings += cut.adminEarnings;
      barbers.set(barberId, barber);
    }

    return NextResponse.json({
      success: true,
      date,
      timeZone: 'America/Bogota',
      totals,
      paymentMethods,
      barbers: [...barbers.values()].sort(
        (left, right) => right.charged - left.charged || left.name.localeCompare(right.name)
      ),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Error al generar el cierre' }, { status: 500 });
  }
}
