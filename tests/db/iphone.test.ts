import { createServer, type Http2Server } from "node:http2";
import { createPublicKey, generateKeyPairSync, verify } from "node:crypto";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { DateTime } from "luxon";
import { pool, q } from "@/lib/db";
import { sendDueAlerts } from "@/lib/alerts";
import { isDeviceToken } from "@/lib/apns";
import { objectionable } from "@/lib/filter";
import { addDays, today } from "@/lib/util";
import { reset } from "../reset";

const keys = generateKeyPairSync("ec", { namedCurve: "P-256" }), good = "a".repeat(64), gone = "b".repeat(64);
const got: { path: string; headers: Record<string, unknown>; body: { aps: { alert: { title: string } }; url: string } }[] = [];
let apple: Http2Server, down = false;
beforeAll(async () => {
  apple = createServer();
  apple.on("stream", (s, h) => { let b = ""; s.on("data", (d) => (b += d)).on("end", () => {
    if (down) { s.respond({ ":status": 503 }); return s.end('{"reason":"ServiceUnavailable"}'); }
    if (String(h[":path"]).endsWith(gone)) { s.respond({ ":status": 410 }); return s.end('{"reason":"Unregistered"}'); }
    got.push({ path: String(h[":path"]), headers: h, body: JSON.parse(b) }); s.respond({ ":status": 200 }); s.end();
  }); });
  await new Promise<void>((r) => apple.listen(0, r));
  Object.assign(process.env, { APNS_HOST: `http://localhost:${(apple.address() as AddressInfo).port}`, APNS_KEY: keys.privateKey.export({ type: "pkcs8", format: "pem" }).toString().replaceAll("\n", "\\n"), APNS_KEY_ID: "KEY1", APPLE_TEAM_ID: "TEAM1", IOS_BUNDLE_ID: "com.example.test" });
});
beforeEach(async () => { got.length = 0; down = false; await reset(process.env.DATABASE_URL!); });
afterAll(async () => { apple.close(); await pool.end(); });

it("alerts iPhones through Apple, once, and forgets phones that removed the app", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const tz = [...Array(26)].map((_, i) => `Etc/GMT${i - 14 < 0 ? "" : "+"}${i - 14}`).find((z) => DateTime.now().setZone(z).hour === 18)!;
  const [u] = await q<{ id: string }>("INSERT INTO users (name,email,password_hash) VALUES ('a','a','x') RETURNING id");
  const [c] = await q<{ id: string }>("INSERT INTO circles (person,timezone,owner_id) VALUES ('Mom',$1,$2) RETURNING id", [tz, u.id]);
  await q("INSERT INTO members VALUES ($1,$2)", [c.id, u.id]); await q("INSERT INTO sessions VALUES ('s',$1,now()+interval '1 day')", [u.id]); await q("INSERT INTO iphones VALUES ($1,$3,'s'),($2,$3,'s')", [good, gone, u.id]);
  await q("INSERT INTO tasks (circle_id,what,day,created_at) VALUES ($1,'Ride',$2,now()-interval '1 hour')", [c.id, addDays(today(tz), 1)]);
  down = true; await sendDueAlerts(); expect(got).toHaveLength(0); // Apple is down, so it tries again next minute
  down = false; await sendDueAlerts(); await sendDueAlerts();
  expect(got).toHaveLength(1);
  expect(got[0]).toMatchObject({ path: `/3/device/${good}`, body: { aps: { alert: { title: "Mom: someone needed" } }, url: `/c/${c.id}` }, headers: { "apns-topic": "com.example.test", "apns-push-type": "alert" } });
  const [h, p, sig] = String(got[0].headers.authorization).replace("bearer ", "").split(".");
  expect(verify("sha256", Buffer.from(`${h}.${p}`), { key: createPublicKey(keys.privateKey), dsaEncoding: "ieee-p1363" }, Buffer.from(sig, "base64url"))).toBe(true);
  expect(JSON.parse(Buffer.from(p, "base64url").toString()).iss).toBe("TEAM1");
  expect(await q("SELECT token FROM iphones")).toEqual([{ token: good }]);
  await q("DELETE FROM sessions"); expect(await q("SELECT token FROM iphones")).toEqual([]); // logging out stops alerts
});
it("checks device addresses, and lets ordinary medical notes through", () => {
  expect([isDeviceToken(good), isDeviceToken("../x"), isDeviceToken("a/".repeat(32))]).toEqual([true, false, false]);
  expect(["Rash on her breast, call Dr. Dick Spicer", "Blood in stool, suppository at 8", "Spicy food upset her"].some((s) => objectionable(s))).toBe(false);
  expect(objectionable("Kill yourself")).toBe(true);
});
