import { useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';

export default function LoginPage() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const type = (() => {
    const t = searchParams.get('type') || 'admin';
    return t === 'barber' ? 'barber' : 'admin';
  })();
  const [credentials, setCredentials] = useState<{ pinCode?: string; email?: string }>({});
  const [selectedShop, setSelectedShop] = useState(searchParams.get('shop') || 'cabelleros');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (type === 'admin') {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'admin', email: credentials.email, shopSlug: selectedShop }),
      });
      const data = await response.json();
      if (data.success) {
        router.push('/');
      }
    } else {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'barber', pinCode: credentials.pinCode, shopSlug: selectedShop }),
      });
      const data = await response.json();
      if (data.success) {
        router.push('/');
      }
    }
  };

  const loginType = type === 'admin' ? 'Administrador' : 'Barbero';
  const switchTo = type === 'admin' ? 'Barbero' : 'Administrador';

  return (
    <main className="flex flex-col items-center justify-center min-h-screen p-6 bg-slate-900 text-white">
      <div className="max-w-md w-full bg-slate-800 p-8 rounded-2xl shadow-xl border border-slate-700 text-center">
        <h1 className="text-3xl font-extrabold tracking-tight mb-2">Cabelleros</h1>
        <p className="text-slate-400 mb-8">Sistema Modular de Gestión de Barbería</p>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label className="block text-sm font-medium mb-2">
              {type === 'admin' ? 'Correo Electrónico' : 'Código PIN'}
            </label>
            <input
              type={type === 'admin' ? 'email' : 'password'}
              placeholder={type === 'admin' ? 'admin@cabelleros.com' : '1234'}
              value={type === 'admin' ? (credentials.email || '') : (credentials.pinCode || '')}
              onChange={(e) =>
                setCredentials({ ...credentials, [type === 'admin' ? 'email' : 'pinCode']: e.target.value })
              }
              required
              className="w-full px-4 py-3 rounded-xl bg-slate-700 text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Shop selector shown only for barber login */}
          {type === 'barber' && (
            <div>
              <label className="block text-sm font-medium mb-2">
                Tienda
              </label>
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

          <div className="flex items-center justify-center gap-3">
            <button
              type="submit"
              className={`w-full py-3 px-4 rounded-xl font-bold transition ${type === 'admin' ? 'bg-slate-700 hover:bg-slate-600 text-white border border-slate-600' : 'bg-amber-500 hover:bg-amber-400 text-slate-900'}`}
            >
              {type === 'admin' ? 'Acceder como Administrador' : 'Acceder como Barbero'}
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