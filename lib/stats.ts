import "server-only";
import { cookies, headers } from "next/headers";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { clientIp } from "./auth";
import { backupsOn } from "./backup";
import { q } from "./db";

const COOKIE = "stats_pass";
export const statsOn = () => (process.env.STATS_PASSWORD ?? "").length >= 12;
const sha = (s: string) => createHash("sha256").update(s).digest();
export const rightPassword = (s: string) => statsOn() && timingSafeEqual(sha(s), sha(process.env.STATS_PASSWORD!));
/** Changing the password signs every browser out of the stats page. */
const pass = () => createHmac("sha256", process.env.STATS_PASSWORD!).update("stats page").digest("hex");
export async function mayView() {
  const c = (await cookies()).get(COOKIE)?.value;
  return statsOn() && !!c && timingSafeEqual(sha(c), sha(pass()));
}
export async function remember() {
  (await cookies()).set(COOKIE, pass(), { httpOnly: true, sameSite: "lax", path: "/", maxAge: 90 * 86400, secure: (process.env.APP_URL ?? "").startsWith("https://") });
}

/** Counts each front page visitor once a day. Skips robots, and whoever is signed in to the stats page. */
export async function frontPageVisitor(): Promise<string | null> {
  const h = await headers(), ua = h.get("user-agent") ?? "";
  if (!statsOn() || (await mayView()) || h.has("next-router-prefetch") || !/Mozilla/.test(ua) || /bot|crawl|spider|slurp|preview|headless|facebookexternal|lighthouse|monitor/i.test(ua)) return null;
  return `${await clientIp()} ${ua}`;
}
export async function countVisitor(who: string) {
  await q("DELETE FROM view_salts WHERE day < current_date");
  await q("INSERT INTO view_salts (salt) VALUES ($1) ON CONFLICT DO NOTHING", [randomBytes(16).toString("hex")]);
  const [s] = await q<{ salt: string }>("SELECT salt FROM view_salts WHERE day=current_date");
  if (s) await q("INSERT INTO front_views (visitor) VALUES ($1) ON CONFLICT DO NOTHING", [sha(s.salt + who).toString("hex").slice(0, 24)]);
}

export type Day = { day: string; visitors: number; signups: number; active: number };
/** Totals only. Never reads tasks, notes, medicines or names. */
export async function getStats() {
  const [[now], days] = await Promise.all([
    q<{ online: number; people: number; families: number; shared: number; week: number; old: number; back: number; reports: number; backup: number | null }>(`SELECT
      (SELECT count(DISTINCT user_id)::int FROM visits WHERE seen_at > now() - interval '3 minutes') AS online,
      (SELECT count(*)::int FROM users) AS people,
      (SELECT count(*)::int FROM circles) AS families,
      (SELECT count(*)::int FROM (SELECT 1 FROM members GROUP BY circle_id HAVING count(*) > 1) x) AS shared,
      (SELECT count(DISTINCT user_id)::int FROM visits WHERE day > current_date - 7) AS week,
      (SELECT count(*)::int FROM users WHERE created_at::date <= current_date - 7) AS old,
      (SELECT count(*)::int FROM users u WHERE EXISTS (SELECT 1 FROM visits v WHERE v.user_id=u.id AND v.day >= u.created_at::date + 7)) AS back,
      (SELECT count(*)::int FROM reports WHERE handled_at IS NULL) AS reports,
      (SELECT (extract(epoch FROM now() - max(made_at)) / 3600)::int FROM backups) AS backup`),
    q<Day>(`SELECT d::date::text AS day,
      (SELECT count(*)::int FROM front_views WHERE day=d::date) AS visitors,
      (SELECT count(*)::int FROM users WHERE created_at::date=d::date) AS signups,
      (SELECT count(*)::int FROM visits WHERE day=d::date) AS active
      FROM generate_series(current_date - 6, current_date, interval '1 day') d ORDER BY d DESC`),
  ]);
  return { ...now, days, backupsOn: backupsOn() };
}
