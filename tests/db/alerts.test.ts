import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { DateTime } from "luxon";
import { pool, q } from "@/lib/db";
import { pushHostOk, sendDueAlerts } from "@/lib/alerts";
import { addDays, clock, dayName, isDay, isTime, today } from "@/lib/util";
import { reset } from "../reset";
beforeEach(() => reset(process.env.DATABASE_URL!));
afterAll(() => pool.end());

/** A fixed-offset zone where it is currently `hour` o'clock. */
const zoneAt = (hour: number) => [...Array(26)].map((_, i) => `Etc/GMT${i - 14 < 0 ? "" : "+"}${i - 14}`).find((z) => DateTime.now().setZone(z).hour === hour)!;
async function circle(tz: string) {
  const ids: string[] = [];
  for (const n of ["a", "b"]) {
    const [u] = await q<{ id: string }>("INSERT INTO users (name,email,password_hash) VALUES ($1,$1,'x') RETURNING id", [n]);
    await q("INSERT INTO push_subs VALUES ($1,$2,'k','k')", [`https://fcm.googleapis.com/${n}`, u.id]);
    ids.push(u.id);
  }
  const [c] = await q<{ id: string }>("INSERT INTO circles (person,timezone,owner_id) VALUES ('Mom',$1,$2) RETURNING id", [tz, ids[0]]);
  for (const id of ids) await q("INSERT INTO members (circle_id,user_id) VALUES ($1,$2)", [c.id, id]);
  const task = async (offset: number, at: string | null, claimed = false, age = "1 hour") => (await q<{ id: string }>(
    "INSERT INTO tasks (circle_id,what,day,at,claimed_by,created_at) VALUES ($1,'Ride',$2,$3,$4,now()-$5::interval) RETURNING id", [c.id, addDays(today(tz), offset), at, claimed ? ids[0] : null, age]))[0].id;
  return { task };
}

it("alerts everyone once, from 6 PM the evening before", async () => {
  const { task } = await circle(zoneAt(18));
  await task(1, "10:00");
  const send = vi.fn(async (_s: unknown, _p: string) => {});
  await Promise.all([sendDueAlerts(send), sendDueAlerts(send)]); // two servers at once
  await sendDueAlerts(send);
  expect(send).toHaveBeenCalledTimes(2);
  expect(JSON.parse(send.mock.calls[0][1])).toMatchObject({ title: "Mom: someone needed", body: "Ride. Tomorrow at 10:00 AM. Nobody has claimed it yet." });
});
it("stays quiet before 6 PM, and for claimed, brand new, past and far-off tasks", async () => {
  const early = await circle(zoneAt(17)); await early.task(1, "10:00");
  await reset(process.env.DATABASE_URL!);
  const { task } = await circle(zoneAt(17));
  await task(1, "10:00"); await task(0, null, true); await task(0, null, false, "1 minute"); await task(0, "09:00"); await task(-1, null); await task(3, null);
  const send = vi.fn(async () => {});
  expect(await sendDueAlerts(send)).toBe(0);
  expect(send).not.toHaveBeenCalled();
});
it("forgets devices that turned alerts off, and retries when nothing got through", async () => {
  const { task } = await circle(zoneAt(18)); await task(1, null);
  vi.spyOn(console, "error").mockImplementation(() => {});
  await sendDueAlerts(async (s) => { throw Object.assign(new Error("x"), { statusCode: s.endpoint.endsWith("a") ? 410 : 503 }); });
  expect(await q("SELECT endpoint FROM push_subs")).toEqual([{ endpoint: "https://fcm.googleapis.com/b" }]);
  const send = vi.fn(async () => {});
  await sendDueAlerts(send);
  expect(send).toHaveBeenCalledTimes(1);
});
it("only accepts real push services", () => {
  expect(["https://fcm.googleapis.com/x", "https://web.push.apple.com/x", "https://updates.push.services.mozilla.com/x"].every(pushHostOk)).toBe(true);
  expect(["http://fcm.googleapis.com/x", "https://localhost/x", "https://evil.com/fcm.googleapis.com", "https://fcm.googleapis.com.evil.com/", "https://xpush.apple.com.evil.io", "no"].some(pushHostOk)).toBe(false);
});
it("dates and times", () => {
  expect(today("America/Los_Angeles", new Date("2027-01-15T04:30:00Z"))).toBe("2027-01-14");
  expect([dayName("2027-01-15", "2027-01-14"), dayName("2027-01-20", "2027-01-14"), clock("14:05"), clock(null)]).toEqual(["Tomorrow", "Wednesday, Jan 20", "2:05 PM", "Any time"]);
  expect([isDay("2027-02-30"), isTime("24:00"), isTime("09:30")]).toEqual([false, false, true]);
});
