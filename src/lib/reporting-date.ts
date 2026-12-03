export const REPORT_TIME_ZONE = 'America/Bogota';

export function getCurrentReportDate(date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: REPORT_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function getReportDateRange(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

  const calendarDate = new Date(`${date}T00:00:00.000Z`);
  if (
    Number.isNaN(calendarDate.getTime()) ||
    calendarDate.toISOString().slice(0, 10) !== date
  ) {
    return null;
  }

  // Bogota stays at UTC-5, so local midnight is 05:00 UTC.
  const start = new Date(`${date}T05:00:00.000Z`);
  return {
    date,
    start,
    end: new Date(start.getTime() + 24 * 60 * 60 * 1000),
  };
}
