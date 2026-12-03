import assert from 'node:assert/strict';
import { randomInt, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import Database from 'better-sqlite3';
import { getCurrentReportDate } from '../src/lib/reporting-date';
import { SESSION_COOKIE_NAME } from '../src/lib/session-shared';

type RequestOptions = {
  method?: string;
  cookie?: string;
  body?: unknown;
};

type ApiResult<T> = {
  response: Response;
  data: T;
};

type AuthResponse = {
  success: boolean;
};

type CreatedResponse = {
  success: boolean;
  id: string;
};

type Barber = {
  id: string;
  email: string | null;
};

type BarberListResponse = {
  success: boolean;
  barbers: Barber[];
};

type Service = {
  id: string;
  price: number;
};

type ServiceListResponse = {
  success: boolean;
  services: Service[];
};

type CutResponse = {
  success: boolean;
  id: string;
  priceCharged: number;
  barberEarnings: number;
  adminEarnings: number;
};

type CutListResponse = {
  success: boolean;
  cuts: Array<{ id: string; barberId: string }>;
};

type Report = {
  success: boolean;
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
  barbers: Array<{
    id: string;
    charged: number;
    barberEarnings: number;
    shopGrossEarnings: number;
  }>;
};

const baseUrl = new URL(process.env.VERIFY_BASE_URL || 'http://localhost:3000');
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const databasePath = resolve(process.cwd(), 'sqlite.db');
const createdBarberIds: string[] = [];
const createdCutIds: string[] = [];
const sessionCookies = new Set<string>();
const passedChecks: string[] = [];

if (baseUrl.protocol !== 'http:' || !localHosts.has(baseUrl.hostname)) {
  throw new Error('La verificación sólo puede ejecutarse contra un servidor HTTP local.');
}
if (!existsSync(databasePath)) {
  throw new Error('No se encontró sqlite.db. Ejecuta npm run setup antes de la verificación.');
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<ApiResult<T>> {
  const headers = new Headers();
  if (options.cookie) headers.set('cookie', options.cookie);
  if (options.body !== undefined) headers.set('content-type', 'application/json');

  const response = await fetch(new URL(path, baseUrl), {
    method: options.method || 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    redirect: 'manual',
  });
  const text = await response.text();
  const data = (text ? JSON.parse(text) : {}) as T;
  return { response, data };
}

function pass(message: string) {
  passedChecks.push(message);
  console.log(`PASS ${message}`);
}

async function login(body: Record<string, string>, label: string): Promise<string> {
  const { response } = await request<AuthResponse>('/api/auth/login', {
    method: 'POST',
    body,
  });
  assert.equal(response.status, 200, `${label} debe iniciar sesión`);

  const cookie = response.headers.get('set-cookie')?.split(';', 1)[0];
  if (typeof cookie !== 'string' || !cookie.startsWith(`${SESSION_COOKIE_NAME}=`)) {
    throw new Error(`${label} debe recibir cookie de sesión`);
  }
  sessionCookies.add(cookie);
  pass(`${label} inicia sesión y recibe cookie`);
  return cookie;
}

async function expectStatus(
  path: string,
  expected: number,
  options: RequestOptions,
  label: string
) {
  const { response, data } = await request<Record<string, unknown>>(path, options);
  assert.equal(response.status, expected, `${label}: ${JSON.stringify(data)}`);
}

function cleanupTestData() {
  if (!createdBarberIds.length) return;

  const database = new Database(databasePath);
  try {
    const barberSlots = createdBarberIds.map(() => '?').join(', ');
    database
      .prepare(`DELETE FROM cuts_log WHERE barber_id IN (${barberSlots})`)
      .run(...createdBarberIds);
    database
      .prepare(`DELETE FROM users WHERE role = 'barber' AND id IN (${barberSlots})`)
      .run(...createdBarberIds);
  } finally {
    database.close();
  }
}

async function main() {
  const shopSlug = process.env.VERIFY_SHOP_SLUG || 'cabelleros';
  const adminEmail = process.env.VERIFY_ADMIN_EMAIL || 'admin@cabelleros.com';
  const adminPassword = process.env.VERIFY_ADMIN_PASSWORD || 'admin123';
  const date = getCurrentReportDate();
  let testError: unknown;

  try {
    const wrongAdmin = await request('/api/auth/login', {
      method: 'POST',
      body: { type: 'admin', email: adminEmail, password: 'invalid-password', shopSlug },
    });
    assert.equal(wrongAdmin.response.status, 401);
    pass('rechaza contraseña incorrecta de administrador');

    const wrongPin = await request('/api/auth/login', {
      method: 'POST',
      body: { type: 'barber', pinCode: '000000', shopSlug },
    });
    assert.equal(wrongPin.response.status, 401);
    pass('rechaza PIN de barbero incorrecto');

    const adminCookie = await login(
      { type: 'admin', email: adminEmail, password: adminPassword, shopSlug },
      'admin'
    );

    const baselineResult = await request<Report>(`/api/reports/close?date=${date}`, {
      cookie: adminCookie,
    });
    assert.equal(baselineResult.response.status, 200);
    const baseline = baselineResult.data;

    const serviceResult = await request<ServiceListResponse>('/api/services', {
      cookie: adminCookie,
    });
    assert.equal(serviceResult.response.status, 200);
    const percentageService = serviceResult.data.services.find((service) => service.id === 'srv-2');
    const fixedService = serviceResult.data.services.find((service) => service.id === 'srv-1');
    assert.ok(percentageService, 'debe existir el servicio srv-2');
    assert.ok(fixedService, 'debe existir el servicio srv-1');
    pass('admin consulta servicios y el cierre base');

    const nonce = randomUUID().slice(0, 8);
    const percentagePin = String(randomInt(100_000, 1_000_000));
    const fixedPin = String(randomInt(100_000, 1_000_000));
    const testBarbers = [
      {
        name: `QA porcentaje ${nonce}`,
        email: null,
        pinCode: percentagePin,
        salaryType: 'percentage',
        salaryValue: 40,
      },
      {
        name: `QA fijo ${nonce}`,
        email: null,
        pinCode: fixedPin,
        salaryType: 'fixed',
        salaryValue: 2_000_000,
      },
    ];

    const barberIds: string[] = [];
    for (const barber of testBarbers) {
      const created = await request<CreatedResponse>('/api/barbers', {
        method: 'POST',
        cookie: adminCookie,
        body: barber,
      });
      assert.equal(created.response.status, 200, 'admin debe crear barbero de prueba');
      assert.ok(created.data.id);
      createdBarberIds.push(created.data.id);
      barberIds.push(created.data.id);
    }
    pass('crea barberos temporales percentage y fixed sin correo');

    const barberList = await request<BarberListResponse>('/api/barbers', {
      cookie: adminCookie,
    });
    assert.equal(barberList.response.status, 200);
    for (const id of barberIds) {
      assert.equal(barberList.data.barbers.find((barber) => barber.id === id)?.email, null);
    }

    const percentageCookie = await login(
      { type: 'barber', pinCode: percentagePin, shopSlug },
      'barbero percentage'
    );
    const fixedCookie = await login(
      { type: 'barber', pinCode: fixedPin, shopSlug },
      'barbero fixed'
    );
    await expectStatus(
      '/api/barbers',
      403,
      { cookie: percentageCookie },
      'barbero no puede consultar gestión de barberos'
    );
    pass('barbero no puede usar endpoints de administración');

    const percentageCut = await request<CutResponse>('/api/cuts', {
      method: 'POST',
      cookie: percentageCookie,
      body: { serviceId: percentageService.id, paymentMethod: 'transfer' },
    });
    assert.equal(percentageCut.response.status, 200);
    createdCutIds.push(percentageCut.data.id);
    assert.equal(percentageCut.data.priceCharged, percentageService.price);
    assert.equal(percentageCut.data.barberEarnings, percentageService.price * 0.4);
    assert.equal(percentageCut.data.adminEarnings, percentageService.price * 0.6);
    pass('corte percentage reparte 40/60 según el acuerdo');

    const fixedCut = await request<CutResponse>('/api/cuts', {
      method: 'POST',
      cookie: fixedCookie,
      body: { serviceId: fixedService.id, paymentMethod: 'cash' },
    });
    assert.equal(fixedCut.response.status, 200);
    createdCutIds.push(fixedCut.data.id);
    assert.equal(fixedCut.data.priceCharged, fixedService.price);
    assert.equal(fixedCut.data.barberEarnings, 0);
    assert.equal(fixedCut.data.adminEarnings, fixedService.price);
    pass('corte fixed asigna 0 al barbero y 100% al ingreso bruto del local');

    for (const [cookie, cutId] of [
      [percentageCookie, percentageCut.data.id],
      [fixedCookie, fixedCut.data.id],
    ]) {
      const barberCuts = await request<CutListResponse>('/api/cuts', { cookie });
      assert.equal(barberCuts.response.status, 200);
      assert.deepEqual(
        barberCuts.data.cuts.map((cut) => cut.id),
        [cutId],
        'cada barbero sólo debe ver sus cortes'
      );
    }
    pass('cada barbero sólo consulta sus propios cortes');

    const reportResult = await request<Report>(`/api/reports/close?date=${date}`, {
      cookie: adminCookie,
    });
    assert.equal(reportResult.response.status, 200);
    const report = reportResult.data;
    const addedCuts = 2;
    const addedCharged = percentageService.price + fixedService.price;
    const addedBarberEarnings = percentageService.price * 0.4;
    const addedShopGross = percentageService.price * 0.6 + fixedService.price;
    assert.equal(report.totals.cuts - baseline.totals.cuts, addedCuts);
    assert.equal(report.totals.charged - baseline.totals.charged, addedCharged);
    assert.equal(
      report.totals.barberEarnings - baseline.totals.barberEarnings,
      addedBarberEarnings
    );
    assert.equal(report.totals.shopGrossEarnings - baseline.totals.shopGrossEarnings, addedShopGross);
    assert.equal(report.paymentMethods.cash.cuts - baseline.paymentMethods.cash.cuts, 1);
    assert.equal(report.paymentMethods.cash.amount - baseline.paymentMethods.cash.amount, fixedService.price);
    assert.equal(report.paymentMethods.transfer.cuts - baseline.paymentMethods.transfer.cuts, 1);
    assert.equal(
      report.paymentMethods.transfer.amount - baseline.paymentMethods.transfer.amount,
      percentageService.price
    );
    pass('dashboard concilia total cobrado, comisiones y métodos de pago');

    const percentageRow = report.barbers.find((barber) => barber.id === barberIds[0]);
    const fixedRow = report.barbers.find((barber) => barber.id === barberIds[1]);
    assert.equal(percentageRow?.charged, percentageService.price);
    assert.equal(percentageRow?.barberEarnings, addedBarberEarnings);
    assert.equal(fixedRow?.charged, fixedService.price);
    assert.equal(fixedRow?.barberEarnings, 0);
    pass('desglose diario por barbero coincide con sus acuerdos');

    const csvResponse = await fetch(new URL(`/api/export?date=${date}`, baseUrl), {
      headers: { cookie: adminCookie },
    });
    const csv = await csvResponse.text();
    assert.equal(csvResponse.status, 200);
    assert.match(csvResponse.headers.get('content-type') || '', /text\/csv/);
    assert.match(csvResponse.headers.get('content-disposition') || '', new RegExp(date));
    for (const id of createdCutIds) assert.ok(csv.includes(id), `CSV debe incluir ${id}`);
    pass('CSV de la fecha seleccionada incluye ambos cortes y sus IDs');

    const adminPage = await fetch(new URL('/admin', baseUrl), {
      headers: { cookie: adminCookie },
      redirect: 'manual',
    });
    const barberPage = await fetch(new URL('/barber', baseUrl), {
      headers: { cookie: fixedCookie },
      redirect: 'manual',
    });
    assert.equal(adminPage.status, 200);
    assert.equal(barberPage.status, 200);
    pass('admin y barbero acceden a la ruta protegida de su rol');
  } catch (error) {
    testError = error;
  } finally {
    try {
      cleanupTestData();
      if (createdBarberIds.length) pass('elimina usuarios y cortes temporales de prueba');
    } catch (error) {
      testError ||= error;
      console.error('ERROR limpiando datos temporales:', error);
    }

    for (const cookie of sessionCookies) {
      try {
        await request('/api/auth/logout', { method: 'POST', cookie });
      } catch {
        // The data cleanup remains the primary guarantee if the server stops during teardown.
      }
    }
  }

  if (testError) throw testError;
  console.log(`\nVerificación local completada: ${passedChecks.length} controles aprobados.`);
}

main().catch((error) => {
  console.error('\nVerificación local fallida:', error);
  process.exitCode = 1;
});
