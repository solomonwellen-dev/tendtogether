"use server";
import { randomBytes } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { q, tx } from "@/lib/db";
import { type Circle, requireMember, requireUser, sessionHash } from "@/lib/auth";
import { PRICE_CENTS, addDays, isDay, isId, isInvite, isTime, today, validZone } from "@/lib/util";
import { appUrl, getStripe } from "@/lib/stripe";
import { paused } from "@/lib/trial";
import { configured, pushHostOk, sendTo } from "@/lib/alerts";
import { type State, text } from "@/lib/form";
import { iphoneAlertsOn, isDeviceToken, sendToIphones } from "@/lib/apns";
import { BLOCKED_WORDS, objectionable } from "@/lib/filter";
import { emailOn, sendEmail } from "@/lib/email";
import { supportEmail } from "@/lib/legal";
import { after } from "next/server";

const refresh = (id: string) => revalidatePath(`/c/${id}`, "layout");
const PAUSED = { error: "The free trial has ended, so this is paused until the family plan is on. See the Family tab." };
const CHANGED = "Someone changed this a moment ago. Here’s the latest.";

export async function createCircle(_: State, f: FormData): Promise<State> {
  const u = await requireUser(), person = text(f, "person", 40), tz = text(f, "timezone", 60);
  if (!person) return { error: "Enter who you’re caring for." };
  if (objectionable(person)) return { error: BLOCKED_WORDS };
  if (!validZone(tz)) return { error: "Choose a time zone." };
  const id = await tx(async (db) => {
    await q("SELECT 1 FROM users WHERE id=$1 FOR UPDATE", [u.id], db); // a double tap must not make two circles
    const [old] = await q<{ id: string }>("SELECT id FROM circles WHERE owner_id=$1", [u.id], db);
    if (old) return old.id;
    const [c] = await q<{ id: string }>("INSERT INTO circles (person,timezone,owner_id) VALUES ($1,$2,$3) RETURNING id", [person, tz, u.id], db);
    await q("INSERT INTO members (circle_id,user_id) VALUES ($1,$2)", [c.id, u.id], db);
    return c.id;
  });
  redirect(`/c/${id}`);
}

export async function joinCircle(token: string, _: State): Promise<State> {
  const u = await requireUser();
  if (!isInvite(token)) return { error: "This invite link isn’t valid." };
  const r = await tx(async (db) => {
    // Locking the circle stops two people taking the last free place at once.
    const [c] = await q<Circle>("SELECT * FROM circles WHERE invite_token=$1 AND invite_expires > now() FOR UPDATE", [token], db);
    if (!c) return { error: "This invite link has expired. Ask your family for a new one." };
    const m = await q<{ user_id: string }>("SELECT user_id FROM members WHERE circle_id=$1", [c.id], db);
    if (!m.some((x) => x.user_id === u.id)) {
      if (paused(c)) return { error: "This circle’s free trial has ended. Ask your family to turn on the family plan, then try again." };
      if (m.length >= 30) return { error: "This circle is full." };
      await q("INSERT INTO members (circle_id,user_id) VALUES ($1,$2)", [c.id, u.id], db);
    }
    return { id: c.id };
  });
  if ("error" in r) return { error: r.error };
  refresh(r.id!);
  redirect(`/c/${r.id}`);
}

export async function newInvite(id: string, _: State): Promise<State> {
  if (paused((await requireMember(id)).circle)) return PAUSED;
  await q("UPDATE circles SET invite_token=$2, invite_expires=now() + interval '7 days' WHERE id=$1", [id, randomBytes(16).toString("base64url")]);
  refresh(id);
  return {};
}
export async function stopInvite(id: string, _: State): Promise<State> {
  await requireMember(id);
  await q("UPDATE circles SET invite_token=NULL, invite_expires=NULL WHERE id=$1", [id]);
  refresh(id);
  return {};
}
/** The owner can remove others; anyone but the owner can leave. Their unfinished tasks go back to needing someone. */
export async function removeMember(id: string, userId: string, _: State): Promise<State> {
  const { user, circle } = await requireMember(id);
  if (!isId(userId) || userId === circle.owner_id || (userId !== user.id && user.id !== circle.owner_id)) return { error: "Only the person who started the circle can do that." };
  await tx(async (db) => {
    await q("DELETE FROM members WHERE circle_id=$1 AND user_id=$2", [id, userId], db);
    await q("UPDATE tasks SET claimed_by=NULL, alerted_at=NULL WHERE circle_id=$1 AND claimed_by=$2 AND done_at IS NULL", [id, userId], db);
    // Otherwise someone who was removed could walk back in with the old link.
    await q("UPDATE circles SET invite_token=NULL, invite_expires=NULL WHERE id=$1", [id], db);
  });
  refresh(id);
  if (userId === user.id) redirect("/");
  return {};
}
export async function deleteCircle(id: string, _: State): Promise<State> {
  const { user, circle } = await requireMember(id);
  if (user.id !== circle.owner_id) return { error: "Only the person who started the circle can delete it." };
  if (circle.plan === "family") return { error: "Cancel the Family plan first, so you aren’t charged again." };
  await q("DELETE FROM circles WHERE id=$1", [id]);
  redirect("/");
}

export async function addTask(id: string, _: State, f: FormData): Promise<State> {
  const { circle } = await requireMember(id);
  if (paused(circle)) return PAUSED;
  const what = text(f, "what", 100), day = text(f, "day", 10), at = text(f, "at", 5), now = today(circle.timezone);
  if (!what) return { error: "Enter what’s needed." };
  if (objectionable(what)) return { error: BLOCKED_WORDS };
  if (!isDay(day) || day < now || day > addDays(now, 731)) return { error: "Choose today or a later day." };
  if (at && !isTime(at)) return { error: "Enter a valid time, or leave it blank." };
  await q("INSERT INTO tasks (circle_id,what,day,at) VALUES ($1,$2,$3,$4)", [id, what, day, at || null]);
  refresh(id);
  return { ok: `Added “${what}”. It needs someone to claim it.` };
}
export async function claimTask(id: string, taskId: string, _: State): Promise<State> {
  const { user, circle } = await requireMember(id);
  if (paused(circle)) return PAUSED;
  const r = isId(taskId) ? await q("UPDATE tasks SET claimed_by=$3 WHERE id=$1 AND circle_id=$2 AND claimed_by IS NULL AND done_at IS NULL RETURNING id", [taskId, id, user.id]) : [];
  refresh(id);
  return r.length ? {} : { error: CHANGED };
}
export async function dropTask(id: string, taskId: string, _: State): Promise<State> {
  const { user } = await requireMember(id);
  const r = isId(taskId) ? await q("UPDATE tasks SET claimed_by=NULL, alerted_at=NULL WHERE id=$1 AND circle_id=$2 AND claimed_by=$3 AND done_at IS NULL RETURNING id", [taskId, id, user.id]) : [];
  refresh(id);
  return r.length ? {} : { error: CHANGED };
}
export async function finishTask(id: string, taskId: string, _: State, f: FormData): Promise<State> {
  const { user } = await requireMember(id), note = text(f, "note", 1000);
  if (objectionable(note)) return { error: BLOCKED_WORDS };
  const ok = isId(taskId) && await tx(async (db) => {
    const [t] = await q<{ what: string }>("UPDATE tasks SET done_at=now() WHERE id=$1 AND circle_id=$2 AND claimed_by=$3 AND done_at IS NULL RETURNING what", [taskId, id, user.id], db);
    if (t && note) await q("INSERT INTO notes (circle_id,user_id,body) VALUES ($1,$2,$3)", [id, user.id, `${t.what}: ${note}`], db);
    return !!t;
  });
  refresh(id);
  return ok ? {} : { error: CHANGED };
}
export async function deleteTask(id: string, taskId: string, _: State): Promise<State> {
  await requireMember(id);
  if (isId(taskId)) await q("DELETE FROM tasks WHERE id=$1 AND circle_id=$2 AND done_at IS NULL", [taskId, id]);
  refresh(id);
  return {};
}

export async function addMed(id: string, _: State, f: FormData): Promise<State> {
  if (paused((await requireMember(id)).circle)) return PAUSED;
  const name = text(f, "med", 80), at = text(f, "medtime", 5);
  if (!name) return { error: "Enter the medicine’s name." };
  if (objectionable(name)) return { error: BLOCKED_WORDS };
  if (!isTime(at)) return { error: "Enter the time it’s due." };
  await q("INSERT INTO meds (circle_id,name,at) VALUES ($1,$2,$3)", [id, name, at]);
  refresh(id);
  return { ok: `Added ${name}.` };
}
export async function deleteMed(id: string, medId: string, _: State): Promise<State> {
  await requireMember(id);
  if (isId(medId)) await q("DELETE FROM meds WHERE id=$1 AND circle_id=$2", [medId, id]);
  refresh(id);
  return {};
}
/** `day` is the day the person was looking at, so a list left open past midnight can't record the wrong one. */
export async function giveMed(id: string, medId: string, day: string, _: State): Promise<State> {
  const { user, circle } = await requireMember(id);
  refresh(id);
  if (day !== today(circle.timezone)) return { error: "It’s a new day, so the list has started fresh. Check it again." };
  const r = isId(medId) ? await q("INSERT INTO doses (med_id,day,given_by) SELECT id,$3::date,$4::uuid FROM meds WHERE id=$1 AND circle_id=$2 ON CONFLICT DO NOTHING RETURNING day", [medId, id, day, user.id]) : [];
  return r.length ? {} : { error: "Stop: someone already marked this as given. Don’t give it again." };
}
export async function undoMed(id: string, medId: string, _: State): Promise<State> {
  const { user, circle } = await requireMember(id);
  if (isId(medId)) await q("DELETE FROM doses d USING meds m WHERE m.id=d.med_id AND m.id=$1 AND m.circle_id=$2 AND d.day=$3 AND d.given_by=$4", [medId, id, today(circle.timezone), user.id]);
  refresh(id);
  return {};
}

export async function addNote(id: string, _: State, f: FormData): Promise<State> {
  const { user, circle } = await requireMember(id), body = text(f, "body", 2000);
  if (paused(circle)) return PAUSED;
  if (!body) return { error: "Write a note first." };
  if (objectionable(body)) return { error: BLOCKED_WORDS };
  await q("INSERT INTO notes (circle_id,user_id,body) VALUES ($1,$2,$3)", [id, user.id, body]);
  refresh(id);
  return { ok: "Posted." };
}
export async function deleteNote(id: string, noteId: string, _: State): Promise<State> {
  const { user } = await requireMember(id);
  if (isId(noteId)) await q("DELETE FROM notes WHERE id=$1 AND circle_id=$2 AND user_id=$3", [noteId, id, user.id]);
  refresh(id);
  return {};
}

export async function saveDevice(sub: { endpoint: string; p256dh: string; auth: string }) {
  const u = await requireUser(), { endpoint, p256dh, auth } = sub ?? {};
  if (![endpoint, p256dh, auth].every((x) => typeof x === "string" && x.length < 1000) || !pushHostOk(endpoint)) return false;
  await q("INSERT INTO push_subs VALUES ($1,$2,$3,$4) ON CONFLICT (endpoint) DO UPDATE SET user_id=$2, p256dh=$3, auth=$4", [endpoint, u.id, p256dh, auth]);
  return true;
}
export async function forgetDevice(endpoint: string) {
  const u = await requireUser();
  await q("DELETE FROM push_subs WHERE endpoint=$1 AND user_id=$2", [String(endpoint), u.id]);
}
export async function testAlert(endpoint: string) {
  const u = await requireUser();
  if (!configured()) return false;
  const subs = await q<{ endpoint: string; p256dh: string; auth: string }>("SELECT * FROM push_subs WHERE endpoint=$1 AND user_id=$2", [String(endpoint), u.id]);
  return (await sendTo(subs, { title: "TendTogether", body: "Alerts are working on this device.", url: "/" })).reached > 0;
}

export async function saveIphone(token: string) {
  const u = await requireUser();
  if (!isDeviceToken(token) || !iphoneAlertsOn()) return false;
  const saved = await q("INSERT INTO iphones SELECT $1, $2, token_hash FROM sessions WHERE token_hash=$3 ON CONFLICT (token) DO UPDATE SET user_id=$2, session_hash=$3 RETURNING token", [token, u.id, await sessionHash()]);
  return saved.length > 0;
}
export async function forgetIphone(token: string) {
  const u = await requireUser();
  await q("DELETE FROM iphones WHERE token=$1 AND user_id=$2", [String(token), u.id]);
}
export async function testIphone(token: string) {
  const u = await requireUser();
  const mine = await q<{ token: string }>("SELECT token FROM iphones WHERE token=$1 AND user_id=$2", [String(token), u.id]);
  return (await sendToIphones(mine.map((x) => x.token), { title: "TendTogether", body: "Alerts are working on this iPhone.", url: "/" })).reached > 0;
}

/** Saves the report, and emails whoever runs the app. The email leaves out the reported words, which may be private. */
async function saveReport(reporter: string, about: string | null, noteId: string | null, body: string) {
  await q("INSERT INTO reports (reporter_id,about_id,note_id,body) VALUES ($1,$2,$3,$4)", [reporter, about, noteId, body]);
  if (emailOn() && supportEmail()) after(() => sendEmail(supportEmail(), "New TendTogether report", "Someone reported a note or a person. Run “npm run reports” to read it. Aim to act within 24 hours.").catch((e) => console.error("Report email failed", e)));
}
/** The note disappears for the person who reported it straight away. */
export async function reportNote(id: string, noteId: string, _: State): Promise<State> {
  const { user } = await requireMember(id);
  const [n] = isId(noteId) ? await q<{ user_id: string | null; body: string }>("SELECT user_id, body FROM notes n WHERE id=$1 AND circle_id=$2 AND user_id IS DISTINCT FROM $3 AND NOT EXISTS (SELECT 1 FROM reports WHERE note_id=n.id AND reporter_id=$3)", [noteId, id, user.id]) : [];
  if (n) await saveReport(user.id, n.user_id, noteId, n.body);
  refresh(id);
  return {};
}
export async function reportPerson(id: string, userId: string, _: State, f: FormData): Promise<State> {
  const { user } = await requireMember(id), why = text(f, "why", 1000);
  if (!why) return { error: "Say what happened." };
  const [m] = isId(userId) && userId !== user.id ? await q("SELECT 1 FROM members WHERE circle_id=$1 AND user_id=$2", [id, userId]) : [];
  if (!m) return { error: CHANGED };
  await saveReport(user.id, userId, null, why);
  return { ok: "Thank you. We’ll look at this within 24 hours." };
}
/** Hides their notes from the person who blocked them. Shared tasks and medicines stay visible so care isn't missed. */
export async function setBlocked(id: string, userId: string, on: boolean, _: State): Promise<State> {
  const { user } = await requireMember(id);
  if (isId(userId) && userId !== user.id) {
    if (on) await q("INSERT INTO blocks SELECT $1, user_id FROM members WHERE circle_id=$2 AND user_id=$3 ON CONFLICT DO NOTHING", [user.id, id, userId]);
    else await q("DELETE FROM blocks WHERE user_id=$1 AND blocked_id=$2", [user.id, userId]);
  }
  refresh(id);
  return {};
}

export async function upgrade(id: string, _: State): Promise<State> {
  const { user, circle } = await requireMember(id);
  if (user.id !== circle.owner_id) return { error: "Only the person who started the circle can upgrade it." };
  if (circle.plan === "family") return { error: "This circle is already on the Family plan." };
  let url: string;
  try {
    const stripe = getStripe();
    if (!stripe) return { error: "Payments aren’t set up yet." };
    url = (await stripe.checkout.sessions.create({
      mode: "subscription", client_reference_id: id,
      ...(circle.stripe_customer_id ? { customer: circle.stripe_customer_id } : { customer_email: user.email }),
      line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: PRICE_CENTS, recurring: { interval: "month" }, product_data: { name: "TendTogether Family" } } }],
      success_url: `${appUrl()}/c/${id}/family?paid=1`, cancel_url: `${appUrl()}/c/${id}/family`,
    })).url!;
  } catch (e) { console.error("Stripe checkout failed", e); return { error: "Couldn’t open checkout. You haven’t been charged. Try again in a minute." }; }
  redirect(url);
}
export async function manageBilling(id: string, _: State): Promise<State> {
  const { user, circle } = await requireMember(id);
  if (user.id !== circle.owner_id) return { error: "Only the person who started the circle can manage billing." };
  let url: string;
  try {
    const stripe = getStripe();
    if (!stripe || !circle.stripe_customer_id) return { error: "Payments aren’t set up yet." };
    url = (await stripe.billingPortal.sessions.create({ customer: circle.stripe_customer_id, return_url: `${appUrl()}/c/${id}/family` })).url;
  } catch (e) { console.error("Stripe portal failed", e); return { error: "Couldn’t open billing. Try again in a minute." }; }
  redirect(url);
}
