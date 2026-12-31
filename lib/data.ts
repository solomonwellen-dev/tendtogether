import "server-only";
import { cache } from "react";
import { q } from "./db";
import { addDays, today } from "./util";
import type { Circle } from "./auth";

export type Member = { id: string; name: string; color: number };
export type Task = { id: string; what: string; day: string; at: string | null; claimed_by: string | null; done: boolean; claimer: string | null };

export const getMembers = cache(async (circleId: string) => (await q<{ id: string; name: string }>(
  "SELECT u.id, u.name FROM members m JOIN users u ON u.id=m.user_id WHERE circle_id=$1 ORDER BY joined_at, u.id", [circleId]))
  .map((m, color): Member => ({ ...m, color })));

/** Everything unfinished, plus the last two weeks of finished tasks. */
export const getTasks = cache((c: Circle) => q<Task>(
  `SELECT t.id, what, day::text, to_char(at,'HH24:MI') AS at, claimed_by, done_at IS NOT NULL AS done, u.name AS claimer
   FROM tasks t LEFT JOIN users u ON u.id=claimed_by WHERE circle_id=$1 AND (done_at IS NULL OR day >= $2)
   ORDER BY t.day, t.at NULLS LAST, t.created_at LIMIT 500`, [c.id, addDays(today(c.timezone), -14)]));

/** Current members by tasks finished, most first. Equal counts share a place: 1, 2, 2, 4. */
export async function getRanking(c: Circle, allTime: boolean) {
  const rows = await q<{ id: string; n: number; place: number }>(
    `SELECT m.user_id AS id, count(t.id)::int AS n, (rank() OVER (ORDER BY count(t.id) DESC))::int AS place
     FROM members m LEFT JOIN tasks t ON t.circle_id=m.circle_id AND t.claimed_by=m.user_id AND t.done_at IS NOT NULL
       AND ($3 OR date_trunc('month', t.done_at AT TIME ZONE $2) = date_trunc('month', now() AT TIME ZONE $2))
     WHERE m.circle_id=$1 GROUP BY m.user_id, m.joined_at ORDER BY n DESC, m.joined_at`, [c.id, c.timezone, allTime]);
  const members = await getMembers(c.id);
  return rows.map((r) => ({ ...r, member: members.find((m) => m.id === r.id)! })).filter((r) => r.member);
}
