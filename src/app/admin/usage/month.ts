import { currentMonth, monthRange } from "@/lib/time";

export function parseMonth(value: string | string[] | undefined): string {
  if (typeof value === "string" && /^\d{4}-\d{2}$/.test(value)) {
    try {
      monthRange(value);
      return value;
    } catch {
      // fall through to the current month
    }
  }
  return currentMonth();
}

export function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  const index = y * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}
