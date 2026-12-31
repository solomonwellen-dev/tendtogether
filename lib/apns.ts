import { connect, type ClientHttp2Session } from "node:http2";
import { sign } from "node:crypto";
import { q } from "./db";

const env = () => ({ key: process.env.APNS_KEY?.replaceAll("\\n", "\n"), keyId: process.env.APNS_KEY_ID, team: process.env.APPLE_TEAM_ID, bundle: process.env.IOS_BUNDLE_ID });
export const iphoneAlertsOn = () => Object.values(env()).every(Boolean);
export const isDeviceToken = (s: unknown): s is string => typeof s === "string" && /^[0-9a-f]{64,200}$/i.test(s);

let saved: { jwt: string; at: number; id: string } | undefined;
/** Apple wants the same pass reused for 20 to 60 minutes. */
function pass() {
  const { key, keyId, team } = env();
  if (saved && saved.id === keyId && Date.now() - saved.at < 45 * 60_000) return saved.jwt;
  const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const body = `${enc({ alg: "ES256", kid: keyId })}.${enc({ iss: team, iat: Math.floor(Date.now() / 1000) })}`;
  const jwt = `${body}.${sign("sha256", Buffer.from(body), { key: key!, dsaEncoding: "ieee-p1363" }).toString("base64url")}`;
  saved = { jwt, at: Date.now(), id: keyId! };
  return jwt;
}
function post(s: ClientHttp2Session, token: string, payload: string) {
  return new Promise<{ status: number; reason?: string }>((res, rej) => {
    const r = s.request({ ":method": "POST", ":path": `/3/device/${token}`, authorization: `bearer ${pass()}`,
      "apns-topic": env().bundle!, "apns-push-type": "alert", "apns-priority": "10", "apns-expiration": String(Math.floor(Date.now() / 1000) + 12 * 3600) });
    let status = 0, body = "";
    r.setEncoding("utf8"); r.setTimeout(10_000, () => r.destroy(new Error("Apple took too long to answer")));
    r.on("response", (h) => { status = Number(h[":status"]); }).on("data", (d) => { body += d; }).on("error", rej)
      .on("end", () => { let reason; try { reason = JSON.parse(body).reason; } catch { /* no body when it worked */ } res({ status, reason }); });
    r.end(payload);
  });
}
/** Sends to iPhones through Apple. Forgets phones that removed the app. */
export async function sendToIphones(tokens: string[], m: { title: string; body: string; url: string }) {
  let reached = 0, retry = false;
  if (!tokens.length || !iphoneAlertsOn()) return { reached, retry };
  const s = connect(process.env.APNS_HOST || "https://api.push.apple.com");
  s.on("error", () => {}); // each request reports its own failure
  try {
    const payload = JSON.stringify({ aps: { alert: { title: m.title, body: m.body }, sound: "default" }, url: m.url });
    await Promise.all(tokens.map(async (t) => {
      try {
        const { status, reason } = await post(s, t, payload);
        if (status === 200) reached++;
        else if (status === 410 || reason === "BadDeviceToken" || reason === "DeviceTokenNotForTopic") await q("DELETE FROM iphones WHERE token=$1", [t]);
        else throw new Error(`${status} ${reason ?? ""}`);
      } catch (e) { retry = true; console.error("iPhone alert failed", (e as Error).message); }
    }));
  } finally { s.close(); }
  return { reached, retry };
}
