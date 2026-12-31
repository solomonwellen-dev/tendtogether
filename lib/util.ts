import { DateTime, IANAZone } from "luxon";
export const TRIAL_DAYS = 30, PRICE_CENTS = 800;
export const isId = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);
export const isInvite = (s: unknown): s is string => typeof s === "string" && /^[\w-]{22}$/.test(s);
export const validZone = (z: string) => IANAZone.isValidZone(z);
export const isDay = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && DateTime.fromISO(s).isValid;
export const isTime = (s: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const today = (tz: string, now = new Date()) => DateTime.fromJSDate(now, { zone: tz }).toISODate()!;
export const addDays = (day: string, n: number) => DateTime.fromISO(day).plus({ days: n }).toISODate()!;
export function dayName(day: string, now: string) {
  const g = Math.round(DateTime.fromISO(day, { zone: "utc" }).diff(DateTime.fromISO(now, { zone: "utc" }), "days").days);
  return g === 0 ? "Today" : g === 1 ? "Tomorrow" : g === -1 ? "Yesterday" : DateTime.fromISO(day).setLocale("en-US").toFormat("cccc, LLL d");
}
export const clock = (t: string | null) => (t ? DateTime.fromISO(`2026-01-01T${t}`).setLocale("en-US").toFormat("h:mm a") : "Any time");
export const clockAt = (d: Date, tz: string) => DateTime.fromJSDate(d, { zone: tz }).setLocale("en-US").toFormat("h:mm a");
export const COLORS = ["#2340c4", "#c23b22", "#8a2f8f", "#0a6a72", "#7d5000", "#4a4f63"];
/** "Mom's", but "the Garcias'" */
export const possessive = (s: string) => (/s$/i.test(s) ? `${s}’` : `${s}’s`);
