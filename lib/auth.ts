import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { q } from "./db";
import { TRIAL_DAYS, isId } from "./util";
import { paymentsOn } from "./stripe";

const COOKIE = "carecircle_session", DAYS = 60;
export type User = { id: string; email: string; name: string };
export type Circle = {
  id: string; person: string; timezone: string; owner_id: string; plan: "free" | "family";
  stripe_customer_id: string | null; invite_token: string | null; invite_expires: Date | null; trial_ends: Date | null;
};

const derive = (pw: string, salt: Buffer) => new Promise<Buffer>((res, rej) =>
  scrypt(pw, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? rej(e) : res(k))));
export async function hashPassword(pw: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await derive(pw, salt)).toString("hex")}`;
}
/** Does the same work when the account does not exist, so timing does not reveal who has one. */
export async function checkPassword(pw: string, stored: string | undefined) {
  const [salt, key] = (stored ?? `${"0".repeat(32)}:${"0".repeat(128)}`).split(":");
  return timingSafeEqual(await derive(pw, Buffer.from(salt, "hex")), Buffer.from(key, "hex")) && !!stored;
}
export const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await q("DELETE FROM sessions WHERE expires_at < now()");
  await q("INSERT INTO sessions VALUES ($1,$2, now() + make_interval(days => $3))", [hash(token), userId, DAYS]);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: DAYS * 86400, secure: (process.env.APP_URL ?? "").startsWith("https://"),
  });
}
export async function sessionHash() { return hash((await cookies()).get(COOKIE)?.value ?? ""); }
export async function endSession() {
  const jar = await cookies(), t = jar.get(COOKIE)?.value;
  if (t) await q("DELETE FROM sessions WHERE token_hash=$1", [hash(t)]);
  jar.delete(COOKIE);
}
export const getUser = cache(async (): Promise<User | null> => {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const [u] = await q<User>("SELECT u.id, email, name FROM sessions s JOIN users u ON u.id=s.user_id WHERE token_hash=$1 AND expires_at > now()", [hash(t)]);
  if (u) await q("INSERT INTO visits (user_id) VALUES ($1) ON CONFLICT (user_id, day) DO UPDATE SET seen_at=now() WHERE visits.seen_at < now() - interval '1 minute'", [u.id]);
  return u ?? null;
});
export async function requireUser() { return (await getUser()) ?? redirect("/login"); }

/** Every circle page and action goes through here. Outsiders get the same "not found" as a wrong link. */
export const requireMember = cache(async (circleId: string) => {
  const user = await requireUser();
  const [circle] = isId(circleId) ? await q<Circle>(
    "SELECT c.* FROM circles c JOIN members m ON m.circle_id=c.id AND m.user_id=$2 WHERE c.id=$1", [circleId, user.id]) : [];
  if (!circle) notFound();
  if (paymentsOn() && !circle.trial_ends)
    [{ trial_ends: circle.trial_ends }] = await q<{ trial_ends: Date }>(
      "UPDATE circles SET trial_ends=coalesce(trial_ends, now() + make_interval(days => $2)) WHERE id=$1 RETURNING trial_ends", [circleId, TRIAL_DAYS]);
  return { user, circle };
});
/** The last address in the list is the one added by the hosting proxy. */
export async function clientIp() { return (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() || "local"; }
