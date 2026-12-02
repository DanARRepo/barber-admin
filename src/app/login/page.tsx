'use client';

import { Suspense, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';

function LoginForm() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const type = (() => {
    const t = searchParams.get('type') || 'admin';
    return t === 'barber' ? 'barber' : 'admin';
  })();
  const [credentials, setCredentials] = useState<{ pinCode?: string; email?: string; password?: string }>({});
  const [selectedShop, setSelectedShop] = useState(searchParams.get('shop') || 'cabelleros');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const payload =
      type === 'admin'
        ? { type: 'admin', email: credentials.email, password: credentials.password, shopSlug: selectedShop }
        : { type: 'barber', pinCode: credentials.pinCode, shopSlug: selectedShop };

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json();

      if (data.success) {
        const role = data.user?.role;
        router.push(role === 'admin' ? '/admin/barbers' : '/barber');
        router.refresh();
      } else {
        setError(data.error || 'No se pudo iniciar sesión');
      }
    } catch {
      setError('Error de conexión con el servidor');
    } finally {
      setLoading(false);
    }
  };

  const switchTo = type === 'admin' ? 'Barbero' : 'Administrador';

  return (
    <main className="flex flex-col items-center justify-center min-h-screen p-6 bg-slate-900 text-white">
      <div className="max-w-md w-full bg-slate-800 p-8 rounded-2xl shadow-xl border border-slate-700 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight mb-2">Cabelleros</h1>
        <p className="text-slate-400 mb-8">Sistema Modular de Gestión de Barbería</p>

        <form onSubmit={handleSubmit} className="space-y-6">
          {type === 'admin' ? (
            <>
              <div>
                <label className="block text-sm font-medium mb-2 text-left">Correo Electrónico</label>
                <input
                  type="email"
                  placeholder="admin@cabelleros.com"
                  value={credentials.email || ''}
                  onChange={(e) => setCredentials({ ...credentials, email: e.target.value })}
                  required
                  className="w-full px-4 py-3 rounded-xl bg-slate-700 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2 text-left">Contraseña</label>
                <input
                  type="password"
                  placeholder="••••••••"
                  value={credentials.password || ''}
                  onChange={(e) => setCredentials({ ...credentials, password: e.target.value })}
                  required
                  className="w-full px-4 py-3 rounded-xl bg-slate-700 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </>
          ) : (
            <div>
              <label className="block text-sm font-medium mb-2 text-left">Código PIN</label>
              <input
                type="password"
                inputMode="numeric"
                placeholder="1234"
                value={credentials.pinCode || ''}
                onChange={(e) => setCredentials({ ...credentials, pinCode: e.target.value })}
                required
                className="w-full px-4 py-3 rounded-xl bg-slate-700 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          )}

          {/* Shop selector shown only for barber login */}
          {type === 'barber' && (
            <div>
              <label className="block text-sm font-medium mb-2 text-left">Tienda</label>
              <select
                value={selectedShop}
                onChange={(e) => setSelectedShop(e.target.value)}
                className="w-full px-4 py-3 rounded-xl bg-slate-700 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
              >
                <option value="cabelleros">Barbería Cabelleros</option>
                {/* Additional shops can be added here */}
              </select>
            </div>
          )}

          {error && (
            <p className="text-sm text-red-400 bg-red-950/40 border border-red-900 rounded-lg py-2 px-3">
              {error}
            </p>
          )}

          <div className="flex items-center justify-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className={`w-full py-3 px-4 rounded-xl font-bold transition disabled:opacity-60 ${type === 'admin' ? 'bg-slate-700 hover:bg-slate-600 text-white border border-slate-600' : 'bg-amber-500 hover:bg-amber-400 text-slate-900'}`}
            >
              {loading
                ? 'Ingresando...'
                : type === 'admin'
                  ? 'Acceder como Administrador'
                  : 'Acceder como Barbero'}
            </button>
          </div>

          <p className="text-sm text-slate-400 mt-2">
            <a
              href={`/login?type=${type === 'admin' ? 'barber' : 'admin'}`}
              className="underline hover:text-amber-400"
            >
              Cambiar a {switchTo}
            </a>
          </p>
        </form>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="flex items-center justify-center min-h-screen bg-slate-900 text-white">
          <p className="text-slate-400">Cargando...</p>
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
