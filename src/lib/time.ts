function validZone(zone: string | undefined): string | null {
  if (!zone) return null;
  try {
    new Intl.DateTimeFormat("en", { timeZone: zone });
    return zone;
  } catch {
    return null;
  }
}

export const APP_TIME_ZONE: string = validZone(process.env.APP_TIME_ZONE) ?? "Europe/Tallinn";

const partsFormat = new Intl.DateTimeFormat("en-US", {
  timeZone: APP_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Local = { year: number; month: number; day: number; hour: number; minute: number; second: number };

function localParts(date: Date): Local {
  const p: Record<string, number> = {};
  for (const part of partsFormat.formatToParts(date)) {
    if (part.type !== "literal") p[part.type] = Number(part.value);
  }
  return { year: p.year, month: p.month, day: p.day, hour: p.hour, minute: p.minute, second: p.second };
}

function offsetMs(date: Date): number {
  const l = localParts(date);
  const asUtc = Date.UTC(l.year, l.month - 1, l.day, l.hour, l.minute, l.second);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

export function formatDate(date: Date): string {
  const l = localParts(date);
  return `${l.day} ${MONTHS[l.month - 1]} ${l.year}`;
}

export function formatDateTime(date: Date): string {
  const l = localParts(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${formatDate(date)}, ${pad(l.hour)}:${pad(l.minute)}`;
}

export function toIsoWithOffset(date: Date): string {
  const l = localParts(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  const off = Math.round(offsetMs(date) / 60000);
  const sign = off < 0 ? "-" : "+";
  const abs = Math.abs(off);
  const ms = String(date.getUTCMilliseconds()).padStart(3, "0");
  return (
    `${l.year}-${pad(l.month)}-${pad(l.day)}T${pad(l.hour)}:${pad(l.minute)}:${pad(l.second)}.${ms}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

function startOfLocalDay(year: number, month: number, day: number): Date {
  const guess = Date.UTC(year, month - 1, day);
  let instant = guess - offsetMs(new Date(guess));
  const second = guess - offsetMs(new Date(instant));
  if (second !== instant) instant = second;
  return new Date(instant);
}

function parseDay(value: string | undefined): { year: number; month: number; day: number } | null {
  const m = value ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : null;
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  return { year, month, day };
}

export function dayRange(from?: string, to?: string): { gte?: Date; lt?: Date } {
  const range: { gte?: Date; lt?: Date } = {};
  const f = parseDay(from);
  if (f) range.gte = startOfLocalDay(f.year, f.month, f.day);
  const t = parseDay(to);
  if (t) range.lt = startOfLocalDay(t.year, t.month, t.day + 1);
  return range;
}

export function monthRange(month: string): { gte: Date; lt: Date } {
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  const mm = m ? Number(m[2]) : 0;
  if (!m || mm < 1 || mm > 12) throw new Error(`Invalid month "${month}", expected YYYY-MM`);
  const year = Number(m[1]);
  return { gte: startOfLocalDay(year, mm, 1), lt: startOfLocalDay(year, mm + 1, 1) };
}

export function currentMonth(): string {
  const l = localParts(new Date());
  return `${l.year}-${String(l.month).padStart(2, "0")}`;
}

// The calendar day (YYYY-MM-DD) in APP_TIME_ZONE, `addDays` from the day of `date`.
export function localDay(date: Date, addDays = 0): string {
  const l = localParts(date);
  return new Date(Date.UTC(l.year, l.month - 1, l.day + addDays)).toISOString().slice(0, 10);
}
