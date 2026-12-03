'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDownToLine, CalendarDays, RefreshCw, Scissors } from 'lucide-react';
import { getCurrentReportDate, REPORT_TIME_ZONE } from '@/lib/reporting-date';

type BarberReport = {
  id: string;
  name: string;
  cuts: number;
  charged: number;
  barberEarnings: number;
  shopGrossEarnings: number;
};

type Report = {
  success: true;
  date: string;
  timeZone: string;
  totals: {
    cuts: number;
    charged: number;
    barberEarnings: number;
    shopGrossEarnings: number;
  };
  paymentMethods: {
    cash: { cuts: number; amount: number };
    transfer: { cuts: number; amount: number };
  };
  barbers: BarberReport[];
};

const currency = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

function formatDate(date: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'full',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00.000Z`));
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [date, setDate] = useState(() => getCurrentReportDate());
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    setReport(null);
    try {
      const response = await fetch(`/api/reports/close?date=${encodeURIComponent(date)}`);
      if (response.status === 401) {
        router.push('/login');
        return;
      }
      const data = await response.json();
      if (response.ok && data.success) {
        setReport(data);
      } else {
        setError(data.error || 'No se pudo cargar el cierre de caja');
      }
    } catch {
      setError('Error de conexión con el servidor');
    } finally {
      setLoading(false);
    }
  }, [date, router]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  };

  const cashShare = report?.totals.charged
    ? Math.round((report.paymentMethods.cash.amount / report.totals.charged) * 100)
    : 0;

  return (
    <div className="min-h-screen bg-[#f5f4f0] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-900 text-amber-400">
              <Scissors size={20} strokeWidth={2.4} />
            </div>
            <div>
              <p className="text-base font-extrabold tracking-tight">Cabelleros</p>
              <p className="text-xs text-slate-500">Panel de Administración</p>
            </div>
          </div>
          <nav className="flex items-center gap-2">
            <a
              href="/admin/barbers"
              className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              Barberos
            </a>
            <button
              onClick={handleLogout}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
            >
              Cerrar sesión
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-10">
        <div className="mb-7 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-amber-700">
              Resumen de operación
            </p>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Cierre de caja</h1>
            <p className="mt-2 text-sm capitalize text-slate-500">
              {formatDate(date)} · Hora Colombia
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 text-slate-500 focus-within:border-amber-500">
              <CalendarDays size={17} />
              <span className="sr-only">Fecha del reporte</span>
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
                className="cursor-pointer bg-transparent text-sm font-medium text-slate-700 outline-none"
              />
            </label>
            <button
              onClick={loadReport}
              disabled={loading}
              aria-label="Actualizar reporte"
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 transition hover:border-slate-400 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
            </button>
            <a
              href={`/api/export?date=${encodeURIComponent(date)}`}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-amber-400"
            >
              <ArrowDownToLine size={17} />
              Exportar CSV
            </a>
          </div>
        </div>

        {error && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <p>{error}</p>
            <button onClick={loadReport} className="font-bold underline underline-offset-2">
              Reintentar
            </button>
          </div>
        )}

        <section className="grid gap-4 lg:grid-cols-[1.25fr_0.75fr]">
          <div className="relative overflow-hidden rounded-3xl bg-slate-950 p-6 text-white shadow-sm sm:p-8">
            <div className="pointer-events-none absolute -right-12 -top-16 h-64 w-64 rounded-full border-[36px] border-amber-400/10" />
            <div className="pointer-events-none absolute -right-2 top-8 h-36 w-36 rounded-full border border-amber-300/20" />
            <div className="relative">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-slate-300">Total cobrado</p>
                <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-amber-300">
                  {loading ? 'Actualizando' : `${report?.totals.cuts ?? 0} cortes`}
                </span>
              </div>
              <p className="mt-3 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
                {currency.format(report?.totals.charged ?? 0)}
              </p>
              <div className="mt-7 h-px bg-white/10" />
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
                <span className="text-slate-400">Efectivo + transferencias</span>
                <span className="font-semibold text-amber-300">
                  {currency.format(
                    (report?.paymentMethods.cash.amount ?? 0) +
                      (report?.paymentMethods.transfer.amount ?? 0)
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            <article className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-500">Comisión de barberos</p>
                <span className="text-xs font-bold uppercase tracking-wide text-slate-400">COP</span>
              </div>
              <p className="mt-3 text-2xl font-extrabold tracking-tight">
                {currency.format(report?.totals.barberEarnings ?? 0)}
              </p>
              <p className="mt-1 text-xs text-slate-400">Según el acuerdo aplicado a cada corte</p>
            </article>
            <article className="rounded-3xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-amber-900">Ingreso bruto del local</p>
                <span className="text-xs font-bold uppercase tracking-wide text-amber-700">COP</span>
              </div>
              <p className="mt-3 text-2xl font-extrabold tracking-tight text-amber-950">
                {currency.format(report?.totals.shopGrossEarnings ?? 0)}
              </p>
              <p className="mt-1 text-xs text-amber-800/70">
                No descuenta sueldos fijos ni otros gastos.
              </p>
            </article>
          </div>
        </section>

        <section className="mt-5 grid gap-4 md:grid-cols-2">
          <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <p className="font-bold">Efectivo</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {report?.paymentMethods.cash.cuts ?? 0} pagos · {cashShare}% del total
                </p>
              </div>
              <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                Caja
              </span>
            </div>
            <p className="px-5 py-4 text-2xl font-extrabold tracking-tight">
              {currency.format(report?.paymentMethods.cash.amount ?? 0)}
            </p>
          </article>
          <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div>
                <p className="font-bold">Transferencia</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {report?.paymentMethods.transfer.cuts ?? 0} pagos
                </p>
              </div>
              <span className="rounded-lg bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-700">
                Digital
              </span>
            </div>
            <p className="px-5 py-4 text-2xl font-extrabold tracking-tight">
              {currency.format(report?.paymentMethods.transfer.amount ?? 0)}
            </p>
          </article>
        </section>

        <section className="mt-8">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-extrabold tracking-tight">Desglose por barbero</h2>
              <p className="mt-1 text-sm text-slate-500">
                Cobros y reparto registrados durante el día seleccionado.
              </p>
            </div>
            {report && (
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                {report.barbers.length} {report.barbers.length === 1 ? 'barbero' : 'barberos'}
              </p>
            )}
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            {loading && !report ? (
              <p className="px-5 py-12 text-center text-sm text-slate-500">
                Cargando el cierre de caja...
              </p>
            ) : report?.barbers.length ? (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Barbero</th>
                      <th className="px-5 py-3 text-right font-semibold">Cortes</th>
                      <th className="px-5 py-3 text-right font-semibold">Cobrado</th>
                      <th className="px-5 py-3 text-right font-semibold">Comisión</th>
                      <th className="px-5 py-3 text-right font-semibold">Bruto local</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.barbers.map((barber) => (
                      <tr key={barber.id} className="transition hover:bg-amber-50/40">
                        <td className="px-5 py-4 font-semibold text-slate-800">{barber.name}</td>
                        <td className="px-5 py-4 text-right tabular-nums">{barber.cuts}</td>
                        <td className="px-5 py-4 text-right font-semibold tabular-nums">
                          {currency.format(barber.charged)}
                        </td>
                        <td className="px-5 py-4 text-right tabular-nums">
                          {currency.format(barber.barberEarnings)}
                        </td>
                        <td className="px-5 py-4 text-right tabular-nums">
                          {currency.format(barber.shopGrossEarnings)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t border-slate-200 bg-slate-50 font-bold">
                    <tr>
                      <td className="px-5 py-4">Total del día</td>
                      <td className="px-5 py-4 text-right tabular-nums">{report.totals.cuts}</td>
                      <td className="px-5 py-4 text-right tabular-nums">
                        {currency.format(report.totals.charged)}
                      </td>
                      <td className="px-5 py-4 text-right tabular-nums">
                        {currency.format(report.totals.barberEarnings)}
                      </td>
                      <td className="px-5 py-4 text-right tabular-nums">
                        {currency.format(report.totals.shopGrossEarnings)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <div className="px-5 py-14 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
                  <CalendarDays size={20} />
                </div>
                <p className="mt-4 font-bold">No hay cortes para esta fecha</p>
                <p className="mt-1 text-sm text-slate-500">
                  Prueba con otro día o registra un corte desde el panel del barbero.
                </p>
              </div>
            )}
          </div>
          <p className="mt-3 text-xs text-slate-400">
            Los datos del reporte se agrupan por día en {REPORT_TIME_ZONE}. El ingreso bruto del local
            no representa utilidad neta.
          </p>
        </section>
      </main>
    </div>
  );
}
