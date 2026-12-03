'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

type SalaryType = 'percentage' | 'fixed';

type Barber = {
  id: string;
  name: string;
  email: string | null;
  salaryType: SalaryType | null;
  salaryValue: number | null;
};

type FormState = {
  id?: string;
  name: string;
  email: string;
  pinCode: string;
  salaryType: SalaryType;
  salaryValue: string;
};

const EMPTY_FORM: FormState = {
  name: '',
  email: '',
  pinCode: '',
  salaryType: 'percentage',
  salaryValue: '50',
};

const money = (value: number) => `$${value.toLocaleString('es-CO')}`;
const formatCOPInput = (value: string) => {
  const digits = value.replace(/\D/g, '');
  return digits ? new Intl.NumberFormat('es-CO').format(Number(digits)) : '';
};

function caretAfterDigits(value: string, digitCount: number): number {
  if (digitCount === 0) return 0;
  let seen = 0;
  for (let index = 0; index < value.length; index += 1) {
    if (/\d/.test(value[index])) seen += 1;
    if (seen === digitCount) return index + 1;
  }
  return value.length;
}

function agreementLabel(barber: Barber): string {
  if (barber.salaryType === 'fixed') {
    return `${money(barber.salaryValue ?? 0)} fijo`;
  }
  return `${barber.salaryValue ?? 0}% por corte`;
}

export default function BarbersPage() {
  const router = useRouter();
  const [barbers, setBarbers] = useState<Barber[]>([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadBarbers = useCallback(async () => {
    setLoading(true);
    setListError('');
    try {
      const response = await fetch('/api/barbers');
      if (response.status === 401) {
        router.push('/login');
        return;
      }
      const data = await response.json();
      if (data.success) {
        setBarbers(data.barbers);
      } else {
        setListError(data.error || 'No se pudieron cargar los barberos');
      }
    } catch {
      setListError('Error de conexión con el servidor');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    loadBarbers();
  }, [loadBarbers]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(timer);
  }, [notice]);

  const openCreate = () => {
    setFormError('');
    setForm({ ...EMPTY_FORM });
  };

  const openEdit = (barber: Barber) => {
    setFormError('');
    setForm({
      id: barber.id,
      name: barber.name,
      email: barber.email ?? '',
      pinCode: '',
      salaryType: barber.salaryType === 'fixed' ? 'fixed' : 'percentage',
      salaryValue: String(barber.salaryValue ?? 0),
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    setFormError('');

    const isEdit = Boolean(form.id);
    const pinCode = form.pinCode.trim();
    const salaryValue = Number(form.salaryValue);

    if (!form.name.trim()) {
      setFormError('El nombre es obligatorio');
      return;
    }
    if (!isEdit && pinCode.length < 4) {
      setFormError('El PIN debe tener al menos 4 dígitos');
      return;
    }
    if (isEdit && pinCode.length > 0 && pinCode.length < 4) {
      setFormError('El PIN debe tener al menos 4 dígitos');
      return;
    }
    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setFormError('El correo no es válido');
      return;
    }
    if (Number.isNaN(salaryValue) || salaryValue < 0) {
      setFormError('El valor del acuerdo debe ser un número positivo');
      return;
    }
    if (form.salaryType === 'percentage' && salaryValue > 100) {
      setFormError('El porcentaje debe estar entre 0 y 100');
      return;
    }

    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      email: form.email.trim() || null,
      salaryType: form.salaryType,
      salaryValue,
    };
    if (pinCode) payload.pinCode = pinCode;

    setSaving(true);
    try {
      const response = await fetch('/api/barbers', {
        method: isEdit ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(isEdit ? { id: form.id, ...payload } : payload),
      });
      const data = await response.json();

      if (response.ok && data.success) {
        setNotice(isEdit ? 'Barbero actualizado' : 'Barbero creado');
        setForm(null);
        await loadBarbers();
      } else {
        setFormError(data.error || 'No se pudo guardar el barbero');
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
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div>
            <p className="text-lg font-extrabold tracking-tight text-slate-900">Cabelleros</p>
            <p className="text-xs text-slate-500">Panel de Administración</p>
          </div>
          <nav className="flex items-center gap-2">
            <a
              href="/admin"
              className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              Dashboard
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

      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Barberos</h1>
            <p className="text-sm text-slate-500">
              Gestiona el equipo y sus acuerdos de comisión
            </p>
          </div>
          <button
            onClick={openCreate}
            className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-900 shadow-sm transition hover:bg-amber-400"
          >
            + Nuevo barbero
          </button>
        </div>

        {notice && (
          <p className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
            {notice}
          </p>
        )}
        {listError && (
          <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">
            {listError}
          </p>
        )}

        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <p className="px-6 py-10 text-center text-sm text-slate-500">Cargando barberos...</p>
          ) : barbers.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-slate-500">
              Aún no hay barberos. Crea el primero para empezar.
            </p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-6 py-3 font-semibold">Barbero</th>
                  <th className="px-6 py-3 font-semibold">Acuerdo</th>
                  <th className="px-6 py-3 text-right font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {barbers.map((barber) => (
                  <tr key={barber.id} className="hover:bg-slate-50/60">
                    <td className="px-6 py-4">
                      <p className="font-medium text-slate-900">{barber.name}</p>
                      <p className="text-xs text-slate-500">
                        {barber.email || 'Sin correo registrado'}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                          barber.salaryType === 'fixed'
                            ? 'bg-indigo-50 text-indigo-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {agreementLabel(barber)}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => openEdit(barber)}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                      >
                        Editar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="mb-1 text-lg font-bold text-slate-900">
              {form.id ? 'Editar barbero' : 'Nuevo barbero'}
            </h2>
            <p className="mb-5 text-sm text-slate-500">
              {form.id
                ? 'Actualiza los datos o el acuerdo de comisión.'
                : 'El barbero podrá iniciar sesión con el PIN definido aquí.'}
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Nombre</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  placeholder="Nombre del barbero"
                  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-200"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Correo <span className="font-normal text-slate-400">(opcional)</span>
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                  placeholder="barbero@cabelleros.com"
                  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-200"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  value={form.pinCode}
                  onChange={(event) => setForm({ ...form, pinCode: event.target.value })}
                  placeholder={form.id ? 'Dejar vacío para no cambiarlo' : 'Mínimo 4 dígitos'}
                  className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Tipo</label>
                  <select
                    value={form.salaryType}
                    onChange={(event) =>
                      setForm({ ...form, salaryType: event.target.value as SalaryType })
                    }
                    className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-200"
                  >
                    <option value="percentage">Porcentaje</option>
                    <option value="fixed">Salario fijo</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    {form.salaryType === 'percentage' ? 'Porcentaje (%)' : 'Monto fijo (COP)'}
                  </label>
                  {form.salaryType === 'fixed' ? (
                    <>
                      <div className="flex items-center rounded-xl border border-slate-300 focus-within:border-amber-400 focus-within:ring-2 focus-within:ring-amber-200">
                        <span className="pl-4 text-sm font-medium text-slate-400">COP $</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={formatCOPInput(form.salaryValue)}
                          onChange={(event) => {
                            const input = event.currentTarget;
                            const cursor = input.selectionStart ?? input.value.length;
                            const digitsBeforeCursor = input.value
                              .slice(0, cursor)
                              .replace(/\D/g, '').length;
                            const digits = input.value.replace(/\D/g, '');
                            const formatted = formatCOPInput(digits);
                            setForm({ ...form, salaryValue: digits });
                            requestAnimationFrame(() => {
                              const position = caretAfterDigits(formatted, digitsBeforeCursor);
                              input.setSelectionRange(position, position);
                            });
                          }}
                          className="min-w-0 flex-1 rounded-r-xl px-3 py-2.5 text-sm focus:outline-none"
                        />
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        Pesos colombianos; sin centavos.
                      </p>
                    </>
                  ) : (
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={form.salaryValue}
                      onChange={(event) => setForm({ ...form, salaryValue: event.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm focus:border-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-200"
                    />
                  )}
                </div>
              </div>

              {formError && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setForm(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-slate-900 transition hover:bg-amber-400 disabled:opacity-60"
                >
                  {saving ? 'Guardando...' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
