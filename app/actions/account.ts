"use server";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { allow, pgCode, q, tx } from "@/lib/db";
import { checkPassword, clientIp, endSession, hash, hashPassword, requireUser, startSession } from "@/lib/auth";
import { isInvite } from "@/lib/util";
import { emailOn, sendEmail } from "@/lib/email";
import { BLOCKED_WORDS, objectionable } from "@/lib/filter";
import { appUrl } from "@/lib/stripe";
import { type State, text } from "@/lib/form";

const next = (f: FormData) => { const j = f.get("join"); return isInvite(j) ? `/join/${j}` : "/"; };

export async function signup(_: State, f: FormData): Promise<State> {
  const name = text(f, "name", 40), email = text(f, "email", 200).toLowerCase(), password = String(f.get("password") ?? "");
  if (!name) return { error: "Enter your name. Your family will see it." };
  if (objectionable(name)) return { error: BLOCKED_WORDS };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: "Enter a valid email address." };
  if (password.length < 10 || password.length > 200) return { error: "Use a password with at least 10 characters." };
  if (!(await allow(`signup:${await clientIp()}`, 15, 60))) return { error: "Too many sign-ups from here. Try again in an hour." };
  try {
    const [u] = await q<{ id: string }>("INSERT INTO users (name,email,password_hash) VALUES ($1,$2,$3) RETURNING id", [name, email, await hashPassword(password)]);
    await startSession(u.id);
  } catch (e) {
    if (pgCode(e) === "23505") return { error: "That email already has an account. Log in instead." };
    throw e;
  }
  redirect(next(f));
}
export async function login(_: State, f: FormData): Promise<State> {
  const email = text(f, "email", 200).toLowerCase(), ip = await clientIp();
  if (!(await allow(`login:${ip}:${email}`, 8, 15)) || !(await allow(`login:${ip}`, 40, 15))) return { error: "Too many tries. Wait 15 minutes and try again." };
  const [u] = await q<{ id: string; password_hash: string }>("SELECT id, password_hash FROM users WHERE email=$1", [email]);
  if (!(await checkPassword(String(f.get("password") ?? "").slice(0, 200), u?.password_hash))) return { error: "That email and password don’t match." };
  await startSession(u.id);
  redirect(next(f));
}
export async function logout() { await endSession(); redirect("/login"); }
/** Notes and finished tasks stay for the family, without a name on them. Unfinished tasks go back to needing someone. */
export async function deleteAccount(_: State): Promise<State> {
  const u = await requireUser();
  try {
    await tx(async (db) => {
      await q("UPDATE tasks SET claimed_by=NULL, alerted_at=NULL WHERE claimed_by=$1 AND done_at IS NULL", [u.id], db);
      await q("DELETE FROM users WHERE id=$1", [u.id], db);
    });
  } catch (e) {
    if (pgCode(e) === "23503") return { error: "Delete the circle you started first, then delete your account." };
    throw e;
  }
  await endSession();
  redirect("/signup");
}

const SENT = { ok: "If that email has an account, a link is on its way. It works for 1 hour. Check your spam folder too." };
/** Answers the same way, just as fast, whether or not the account exists. */
export async function forgotPassword(_: State, f: FormData): Promise<State> {
  const email = text(f, "email", 200).toLowerCase();
  if (!emailOn()) return { error: "Password reset isn’t set up yet." };
  if (!(await allow(`forgot:${await clientIp()}`, 10, 60))) return { error: "Too many tries. Wait an hour and try again." };
  if (!(await allow(`forgot:${email}`, 3, 60))) return SENT; // don't let anyone flood someone's inbox
  after(async () => {
    try {
      const [u] = await q<{ id: string; name: string }>("SELECT id, name FROM users WHERE email=$1", [email]);
      if (!u) return;
      const token = randomBytes(16).toString("base64url");
      await q("DELETE FROM password_resets WHERE expires_at < now()");
      await q("INSERT INTO password_resets VALUES ($1,$2, now() + interval '1 hour')", [hash(token), u.id]);
      await sendEmail(email, "Reset your TendTogether password", `Hi ${u.name},\n\nOpen this link to choose a new password:\n${appUrl()}/reset/${token}\n\nIt works once, for 1 hour. If you didn’t ask for this, ignore this email. Your password hasn’t changed.`);
    } catch (e) { console.error("Password reset email failed", e); }
  });
  return SENT;
}
export async function resetPassword(token: string, _: State, f: FormData): Promise<State> {
  const password = String(f.get("password") ?? "");
  if (password.length < 10 || password.length > 200) return { error: "Use a password with at least 10 characters." };
  if (!(await allow(`reset:${await clientIp()}`, 20, 60))) return { error: "Too many tries. Wait an hour and try again." };
  const next = await hashPassword(password);
  const id = isInvite(token) ? await tx(async (db) => {
    const [t] = await q<{ user_id: string }>("DELETE FROM password_resets WHERE token_hash=$1 AND expires_at > now() RETURNING user_id", [hash(token)], db);
    if (!t) return null;
    await q("UPDATE users SET password_hash=$2 WHERE id=$1", [t.user_id, next], db);
    // Log out every device and cancel other links, in case someone else had access.
    await q("DELETE FROM sessions WHERE user_id=$1", [t.user_id], db);
    await q("DELETE FROM password_resets WHERE user_id=$1", [t.user_id], db);
    return t.user_id;
  }) : null;
  if (!id) return { error: "This link has expired or was already used. Ask for a new one." };
  await startSession(id);
  redirect("/");
}
