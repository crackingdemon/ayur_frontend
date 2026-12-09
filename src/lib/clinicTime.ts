/**
 * Dates and times are shown and entered in the CLINIC's timezone (from
 * /auth/me), not the browser's, so staff working remotely or on a device with
 * a wrong timezone still see and book the clinic's real hours.
 */
const DEFAULT_TZ = 'Asia/Kolkata';

function parts(date: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const p: Record<string, string> = {};
  for (const { type, value } of fmt.formatToParts(date)) p[type] = value;
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** Current clinic-local date (YYYY-MM-DD) and time (HH:mm). */
export function clinicNow(timeZone = DEFAULT_TZ): { date: string; time: string } {
  return parts(new Date(), timeZone);
}

/** Clinic-local YYYY-MM-DD of an instant. */
export function clinicDateOf(iso: string | Date, timeZone = DEFAULT_TZ): string {
  return parts(new Date(iso), timeZone).date;
}

export function formatClinicTime(iso: string | Date, timeZone = DEFAULT_TZ): string {
  return new Date(iso).toLocaleTimeString('en-IN', { timeZone, hour: '2-digit', minute: '2-digit' });
}

export function formatClinicDate(iso: string | Date, timeZone = DEFAULT_TZ, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }): string {
  return new Date(iso).toLocaleDateString('en-IN', { timeZone, ...opts });
}

export function formatClinicDateTime(iso: string | Date, timeZone = DEFAULT_TZ): string {
  return `${formatClinicDate(iso, timeZone)}, ${formatClinicTime(iso, timeZone)}`;
}

export function formatMoney(amount: number | string | null | undefined): string {
  const n = Number(amount ?? 0);
  return `₹${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Minutes since clinic-local midnight (for timeline placement). */
export function clinicMinutesOfDay(iso: string | Date, timeZone = DEFAULT_TZ): number {
  const [h, m] = parts(new Date(iso), timeZone).time.split(':').map(Number);
  return h * 60 + m;
}

/** YYYY-MM-DD ± n days (calendar arithmetic, timezone-free). */
export function addDaysToDateString(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

/** "Wednesday, 9 December" for a YYYY-MM-DD clinic date. */
export function formatDateString(date: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-IN', { timeZone: 'UTC', ...opts });
}
