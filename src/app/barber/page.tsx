'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';

type PaymentMethod = 'cash' | 'transfer';

type Service = {
  id: string;
  name: string;
  description: string | null;
  durationMins: number | null;
  price: number;
};

type Cut = {
  id: string;
  barberEarnings: number;
  priceCharged: number;
  createdAt: string;
};

const money = (value: number) => `$${value.toLocaleString('es-CO')}`;

function startOfToday(): number {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export default function BarberPanelPage() {
  const router = useRouter();
  const [services, setServices] = useState<Service[]>([]);
  const [cuts, setCuts] = useState<Cut[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [selected, setSelected] = useState<Service | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [servicesRes, cutsRes] = await Promise.all([
        fetch('/api/services'),
        fetch('/api/cuts'),
      ]);
      if (servicesRes.status === 401 || cutsRes.status === 401) {
        router.push('/login');
        return;
      }
      const servicesData = await servicesRes.json();
      const cutsData = await cutsRes.json();
      if (servicesData.success) setServices(servicesData.services);
      else setLoadError(servicesData.error || 'No se pudieron cargar los servicios');
      if (cutsData.success) setCuts(cutsData.cuts);
    } catch {
      setLoadError('Error de conexión con el servidor');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3000);
    return () => clearTimeout(timer);
  }, [notice]);

  const dayStats = useMemo(() => {
    const from = startOfToday();
    const today = cuts.filter((cut) => new Date(cut.createdAt).getTime() >= from);
    return {
      count: today.length,
      earnings: today.reduce((sum, cut) => sum + cut.barberEarnings, 0),
      charged: today.reduce((sum, cut) => sum + cut.priceCharged, 0),
    };
  }, [cuts]);

  const openService = (service: Service) => {
    setFormError('');
    setPaymentMethod('cash');
    setSelected(service);
  };

  const registerCut = async () => {
    if (!selected) return;
    setSaving(true);
    setFormError('');
    try {
      const response = await fetch('/api/cuts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serviceId: selected.id, paymentMethod }),
      });
      const data = await response.json();
      if (response.ok && data.success) {
        setSelected(null);
        setNotice(`Corte registrado · ${money(data.barberEarnings)} para ti`);
        await loadData();
      } else {
        setFormError(data.error || 'No se pudo registrar el corte');
      }
    } catch {
      setFormError('Error de conexión con el servidor');
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="min-h-screen bg-slate-900 text-white">
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <div>
            <p className="text-lg font-extrabold tracking-tight">Cabelleros</p>
            <p className="text-xs text-slate-400">Registro rápido de cortes</p>
          </div>
          <button
            onClick={handleLogout}
            className="rounded-lg border border-slate-700 px-3 py-2 text-sm font-medium text-slate-300 transition hover:bg-slate-800"
          >
            Cerrar sesión
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <section className="mb-6 rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-800 to-slate-900 p-5">
          <p className="text-sm text-slate-400">Ganancia de hoy</p>
          <p className="mt-1 text-4xl font-extrabold tracking-tight text-amber-400">
            {money(dayStats.earnings)}
          </p>
          <div className="mt-3 flex gap-4 text-sm text-slate-400">
            <span>{dayStats.count} cortes</span>
            <span aria-hidden>·</span>
            <span>Facturado {money(dayStats.charged)}</span>
          </div>
        </section>

        {notice && (
          <p className="mb-4 rounded-xl border border-emerald-800 bg-emerald-950/50 px-4 py-3 text-sm text-emerald-300">
            {notice}
          </p>
        )}
        {loadError && (
          <p className="mb-4 rounded-xl border border-red-800 bg-red-950/50 px-4 py-3 text-sm text-red-300">
            {loadError}
          </p>
        )}

        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-slate-400">
          Selecciona un servicio
        </h2>

        {loading ? (
          <p className="rounded-2xl border border-slate-800 bg-slate-800/40 px-4 py-10 text-center text-sm text-slate-400">
            Cargando servicios...
          </p>
        ) : services.length === 0 ? (
          <p className="rounded-2xl border border-slate-800 bg-slate-800/40 px-4 py-10 text-center text-sm text-slate-400">
            No hay servicios disponibles.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {services.map((service) => (
              <button
                key={service.id}
                onClick={() => openService(service)}
                className="flex flex-col items-start rounded-2xl border border-slate-700 bg-slate-800 p-5 text-left transition hover:border-amber-500 hover:bg-slate-700 active:scale-[0.98]"
              >
                <span className="text-base font-bold text-white">{service.name}</span>
                {service.description && (
                  <span className="mt-1 line-clamp-2 text-xs text-slate-400">
                    {service.description}
                  </span>
                )}
                <span className="mt-3 text-xl font-extrabold text-amber-400">
                  {money(service.price)}
                </span>
              </button>
            ))}
          </div>
        )}
      </main>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/70 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-slate-800 p-6 shadow-2xl sm:rounded-3xl">
            <p className="text-sm text-slate-400">Registrar corte</p>
            <h3 className="mt-1 text-xl font-bold">{selected.name}</h3>
            <p className="mt-1 text-2xl font-extrabold text-amber-400">{money(selected.price)}</p>

            <p className="mt-5 mb-2 text-sm font-medium text-slate-300">Método de pago</p>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => setPaymentMethod('cash')}
                className={`rounded-xl border px-4 py-4 text-sm font-bold transition ${
                  paymentMethod === 'cash'
                    ? 'border-amber-500 bg-amber-500 text-slate-900'
                    : 'border-slate-600 bg-slate-700 text-slate-200 hover:bg-slate-600'
                }`}
              >
                Efectivo
              </button>
              <button
                onClick={() => setPaymentMethod('transfer')}
                className={`rounded-xl border px-4 py-4 text-sm font-bold transition ${
                  paymentMethod === 'transfer'
                    ? 'border-amber-500 bg-amber-500 text-slate-900'
                    : 'border-slate-600 bg-slate-700 text-slate-200 hover:bg-slate-600'
                }`}
              >
                Transferencia
              </button>
            </div>

            {formError && (
              <p className="mt-4 rounded-lg border border-red-800 bg-red-950/50 px-3 py-2 text-sm text-red-300">
                {formError}
              </p>
            )}

            <div className="mt-6 flex gap-3">
              <button
                onClick={() => setSelected(null)}
                disabled={saving}
                className="flex-1 rounded-xl border border-slate-600 px-4 py-3.5 text-sm font-medium text-slate-200 transition hover:bg-slate-700 disabled:opacity-60"
              >
                Cancelar
              </button>
              <button
                onClick={registerCut}
                disabled={saving}
                className="flex-[2] rounded-xl bg-amber-500 px-4 py-3.5 text-base font-extrabold text-slate-900 transition hover:bg-amber-400 disabled:opacity-60"
              >
                {saving ? 'Registrando...' : 'Registrar corte'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
