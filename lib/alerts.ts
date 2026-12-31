import * as webpush from "web-push";
import { q } from "./db";
import { iphoneAlertsOn, sendToIphones } from "./apns";
import { paymentsOn } from "./stripe";
import { clock, dayName, today } from "./util";

type Sub = { endpoint: string; p256dh: string; auth: string };
export type Send = (sub: Sub, payload: string) => Promise<unknown>;

export function configured() {
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_CONTACT: contact } = process.env;
  if (!pub || !priv || !contact) return false;
  webpush.setVapidDetails(contact, pub, priv);
  return true;
}
/** Only real browser push services, so a made-up address can't make the server call somewhere else. */
export function pushHostOk(endpoint: string) {
  try {
    const u = new URL(endpoint);
    return u.protocol === "https:" && !u.port && /^(fcm\.googleapis\.com|([\w-]+\.)*push\.apple\.com|([\w-]+\.)*push\.services\.mozilla\.com|([\w-]+\.)*notify\.windows\.com)$/.test(u.hostname);
  } catch { return false; }
}
const viaWebPush: Send = (s, payload) =>
  webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 12 * 3600, timeout: 10_000 });

/** Returns how many devices were reached. Forgets devices that have turned alerts off. */
export async function sendTo(subs: Sub[], message: { title: string; body: string; url: string }, send: Send = viaWebPush) {
  let reached = 0, retry = false;
  await Promise.all(subs.map(async (s) => {
    try { await send(s, JSON.stringify(message)); reached++; }
    catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await q("DELETE FROM push_subs WHERE endpoint=$1", [s.endpoint]);
      else { retry = true; console.error("Alert failed", code ?? (e as Error).message); }
    }
  }));
  return { reached, retry };
}

/**
 * Alerts the whole circle about tasks nobody has claimed, from 6 PM the evening before
 * (circle's time zone) until the task is due. New tasks get 30 minutes to be claimed first.
 * Marking the row before sending means two servers never alert twice.
 */
export async function sendDueAlerts(send?: Send) {
  const due = await q<{ id: string; circle_id: string; what: string; day: string; at: string | null; person: string; timezone: string }>(
    `UPDATE tasks t SET alerted_at=now() FROM circles c
     WHERE c.id=t.circle_id AND t.claimed_by IS NULL AND t.done_at IS NULL AND t.alerted_at IS NULL
       AND t.created_at < now() - interval '30 minutes'
       AND (now() AT TIME ZONE c.timezone) >= t.day - interval '6 hours'
       AND (now() AT TIME ZONE c.timezone) < t.day + coalesce(t.at, time '23:59')
       AND (NOT $1::boolean OR c.plan='family' OR c.trial_ends IS NULL OR c.trial_ends > now()) -- nobody can claim in a paused circle
       AND EXISTS (SELECT 1 FROM members m WHERE m.circle_id=c.id AND (EXISTS (SELECT 1 FROM push_subs p WHERE p.user_id=m.user_id) OR ($2::boolean AND EXISTS (SELECT 1 FROM iphones i WHERE i.user_id=m.user_id))))
     RETURNING t.id, t.circle_id, t.what, t.day::text, to_char(t.at,'HH24:MI') AS at, c.person, c.timezone`, [paymentsOn(), iphoneAlertsOn()]);
  for (const t of due) {
    const subs = await q<Sub>("SELECT endpoint, p256dh, auth FROM push_subs p JOIN members m USING (user_id) WHERE m.circle_id=$1", [t.circle_id]);
    const phones = await q<{ token: string }>("SELECT token FROM iphones i JOIN members m USING (user_id) WHERE m.circle_id=$1", [t.circle_id]);
    const when = `${dayName(t.day, today(t.timezone))}${t.at ? ` at ${clock(t.at)}` : ""}`;
    const message = { title: `${t.person}: someone needed`, body: `${t.what}. ${when}. Nobody has claimed it yet.`, url: `/c/${t.circle_id}` };
    const [web, ios] = await Promise.all([sendTo(subs, message, send), sendToIphones(phones.map((p) => p.token), message)]);
    if (!web.reached && !ios.reached && (web.retry || ios.retry)) await q("UPDATE tasks SET alerted_at=NULL WHERE id=$1", [t.id]);
  }
  return due.length;
}
