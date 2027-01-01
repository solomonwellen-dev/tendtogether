import { execFile } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { promisify } from "node:util";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { backUpIfDue } from "@/lib/backup";
import { pool, q } from "@/lib/db";
import { SKIPPED, TABLES, unlock } from "@/scripts/backup-core.mjs";
import { reset } from "../reset";

const files = new Map<string, Buffer>(), seen: string[] = [], other = new URL(process.env.DATABASE_URL!);
other.pathname = "/tt_restore_test";
let bucket: Server, down = false;
const at = (s: string) => new Date(s), run = promisify(execFile);
const tool = (args: string[], env: Record<string, string> = {}) => run("node", ["scripts/backups.mjs", ...args], { env: { ...process.env, DATABASE_URL: other.href, ...env } });
beforeAll(async () => {
  bucket = createServer((req, res) => {
    const u = new URL(req.url!, "http://x"), name = u.pathname.replace("/box/", ""), b: Buffer[] = [];
    seen.push(String(req.headers.authorization));
    req.on("data", (d) => b.push(d)).on("end", () => {
      if (down) { res.statusCode = 503; return res.end(); }
      if (req.method === "PUT") files.set(name, Buffer.concat(b));
      else if (req.method === "DELETE") { files.delete(name); res.statusCode = 204; }
      else if (u.searchParams.has("list-type")) return res.end(`<R>${[...files.keys()].map((k) => `<Contents><Key>${k}</Key></Contents>`).join("")}</R>`);
      else if (!files.has(name)) res.statusCode = 404;
      else return res.end(files.get(name));
      res.end();
    });
  });
  await new Promise<void>((r) => bucket.listen(0, r));
  Object.assign(process.env, { BACKUP_BUCKET_URL: `http://localhost:${(bucket.address() as AddressInfo).port}/box`, BACKUP_ACCESS_KEY_ID: "id", BACKUP_SECRET_ACCESS_KEY: "secret", BACKUP_KEY: "k".repeat(40) });
  await q("DROP DATABASE IF EXISTS tt_restore_test"); await q("CREATE DATABASE tt_restore_test");
  vi.spyOn(console, "log").mockImplementation(() => {});
});
beforeEach(async () => {
  files.clear(); down = false; await reset(process.env.DATABASE_URL!);
  const [u] = await q<{ id: string }>("INSERT INTO users (email,password_hash,name) VALUES ('ana@example.com','h','Ana 💛 \"O''Neil\"') RETURNING id"), [v] = await q<{ id: string }>("INSERT INTO users (email,password_hash,name) VALUES ('ben@example.com','h','Ben') RETURNING id");
  const [c] = await q<{ id: string }>("INSERT INTO circles (person,timezone,owner_id) VALUES ('Mom','America/Chicago',$1) RETURNING id", [u.id]);
  await q("INSERT INTO members (circle_id,user_id) VALUES ($1,$2),($1,$3)", [c.id, u.id, v.id]);
  await q("INSERT INTO tasks (circle_id,what,day,at,claimed_by) VALUES ($1,'Ride','2027-01-05','08:30',$2),($1,'Bins','2027-01-06',NULL,NULL)", [c.id, v.id]);
  const [m] = await q<{ id: string }>("INSERT INTO meds (circle_id,name,at) VALUES ($1,'Pill','09:00') RETURNING id", [c.id]); await q("INSERT INTO doses (med_id,day,given_by) VALUES ($1,current_date,$2)", [m.id, u.id]);
  const [n] = await q<{ id: string }>("INSERT INTO notes (circle_id,user_id,body) VALUES ($1,$2,$3) RETURNING id", [c.id, u.id, "Line one\nline \\two\t<b>é</b>"]);
  await q("INSERT INTO push_subs VALUES ('https://x',$1,'p','a')", [u.id]); await q("INSERT INTO visits (user_id) VALUES ($1)", [u.id]); await q("INSERT INTO front_views (visitor) VALUES ('z')");
  await q("INSERT INTO reports (reporter_id,about_id,note_id,body) VALUES ($1,$2,$3,'x')", [v.id, u.id, n.id]); await q("INSERT INTO blocks VALUES ($1,$2)", [v.id, u.id]);
  await q("INSERT INTO sessions VALUES ('secret-login',$1,now()+interval '1 day')", [u.id]);
});
afterAll(async () => { bucket.close(); await q("DROP DATABASE IF EXISTS tt_restore_test"); await pool.end(); });

it("covers every table, so a new one can't be forgotten", async () => {
  const all = await q<{ t: string }>("SELECT tablename AS t FROM pg_tables WHERE schemaname='public' ORDER BY 1");
  expect(all.map((r) => r.t)).toEqual([...TABLES, ...SKIPPED].sort());
});

it("backs up once a day, keeps 14 days, and leaves other files alone", async () => {
  files.set("backup-2026-12-01T09-00-00Z.ttb", Buffer.from("old")); files.set("holiday.jpg", Buffer.from("x"));
  expect(await backUpIfDue(at("2027-01-01T08:00:00Z"))).toBe("backup-2027-01-01T08-00-00Z.ttb"); // the last one was missed
  expect(await backUpIfDue(at("2027-01-01T08:30:00Z"))).toBeNull();
  const two = await Promise.all([backUpIfDue(at("2027-01-01T09:05:00Z")), backUpIfDue(at("2027-01-01T09:05:00Z"))]); // two servers
  expect(two.filter(Boolean)).toHaveLength(1);
  expect(await backUpIfDue(at("2027-01-02T08:59:00Z"))).toBeNull();
  expect([...files.keys()].sort()).toEqual(["backup-2027-01-01T08-00-00Z.ttb", "backup-2027-01-01T09-05-00Z.ttb", "holiday.jpg"]);
  expect(seen[0]).toMatch(/^AWS4-HMAC-SHA256 Credential=id\/\d{8}\/auto\/s3\/aws4_request/);
});

it("doesn't count a failed backup, and tries again", async () => {
  down = true; await expect(backUpIfDue(at("2027-01-01T10:00:00Z"))).rejects.toThrow("503"); expect(await q("SELECT 1 FROM backups")).toHaveLength(0);
  down = false; expect(await backUpIfDue(at("2027-01-01T10:10:00Z"))).toBeTruthy();
});

it("is unreadable without the key, and notices damage", async () => {
  const name = (await backUpIfDue(at("2027-01-01T10:00:00Z")))!, file = files.get(name)!;
  expect(file.includes("ana@example.com")).toBe(false);
  const text = await unlock(file); expect(text).toContain("ana@example.com"); expect(text).not.toContain("secret-login");
  const bad = Buffer.from(file); bad[bad.length - 1] ^= 1; await expect(unlock(bad)).rejects.toThrow();
  const k = process.env.BACKUP_KEY; process.env.BACKUP_KEY = "j".repeat(40); await expect(unlock(file)).rejects.toThrow(); process.env.BACKUP_KEY = k;
});

it("restores everything exactly, and only into an empty database", async () => {
  const name = (await backUpIfDue(at("2027-01-01T10:00:00Z")))!;
  expect((await tool(["check"])).stdout).toContain(name);
  await tool(["restore", name]);
  const db = new pg.Client({ connectionString: other.href }); await db.connect();
  try {
    for (const t of TABLES) {
      const sql = `SELECT x::text AS r FROM ${t} x ORDER BY 1`, a = await q(sql);
      expect(a.length, t).toBeGreaterThan(0); expect((await db.query(sql)).rows, t).toEqual(a);
    }
    await expect(tool(["restore", name])).rejects.toMatchObject({ stderr: expect.stringContaining("already has people in it") });
    expect((await db.query("SELECT 1 FROM users")).rowCount).toBe(2);
  } finally { await db.end(); }
});
