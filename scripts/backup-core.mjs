// Shared by the nightly backup and "npm run backups".
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { promisify } from "node:util";
import { gunzip, gzip } from "node:zlib";
import { AwsClient } from "aws4fetch";

/** Saved, in an order that can be put back: a table comes after the ones it points to. */
export const TABLES = ["users", "circles", "members", "tasks", "meds", "doses", "notes", "push_subs", "visits", "reports", "blocks", "front_views"];
/** Left out on purpose: logins, reset links and other short-lived things. */
export const SKIPPED = ["sessions", "iphones", "password_resets", "attempts", "view_salts", "backups"];
export const KEEP_DAYS = 14;
const MAGIC = Buffer.from("TTB1");

export function backupsOn() {
  const e = process.env;
  return !!(e.BACKUP_BUCKET_URL && e.BACKUP_ACCESS_KEY_ID && e.BACKUP_SECRET_ACCESS_KEY && (e.BACKUP_KEY ?? "").length >= 32);
}
const key = () => createHash("sha256").update(/** @type {string} */ (process.env.BACKUP_KEY)).digest();

/** @param {string} text */
export async function lock(text) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(await promisify(gzip)(text)), c.final()]);
  return Buffer.concat([MAGIC, iv, c.getAuthTag(), body]);
}
/** Throws if the key is wrong or even one byte has changed. @param {Buffer} file */
export async function unlock(file) {
  if (!file.subarray(0, 4).equals(MAGIC)) throw new Error("This isn't a TendTogether backup.");
  const d = createDecipheriv("aes-256-gcm", key(), file.subarray(4, 16), { authTagLength: 16 });
  d.setAuthTag(file.subarray(16, 32));
  return (await promisify(gunzip)(Buffer.concat([d.update(file.subarray(32)), d.final()]))).toString("utf8");
}

/** @param {string} method @param {string} path @param {Buffer} [body] */
async function call(method, path, body) {
  const base = /** @type {string} */ (process.env.BACKUP_BUCKET_URL).replace(/\/$/, "");
  if (!/^https:\/\/|^http:\/\/localhost[:/]/.test(base)) throw new Error("BACKUP_BUCKET_URL must start with https://");
  const s3 = new AwsClient({ accessKeyId: process.env.BACKUP_ACCESS_KEY_ID ?? "", secretAccessKey: process.env.BACKUP_SECRET_ACCESS_KEY ?? "", service: "s3", region: process.env.BACKUP_REGION || "auto", retries: 2 });
  const r = await s3.fetch(base + path, { method, body: body && new Uint8Array(body), signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Error(`Backup storage answered ${r.status} to ${method}`);
  return Buffer.from(await r.arrayBuffer());
}
/** @param {string} name @param {Buffer} file */
export const put = (name, file) => call("PUT", `/${name}`, file);
/** @param {string} name */
export const get = (name) => call("GET", `/${name}`);
/** @param {string} name */
export const remove = (name) => call("DELETE", `/${name}`);
/** Oldest first. Ignores anything in the bucket that isn't one of our backups. @returns {Promise<string[]>} */
export async function list() {
  const xml = (await call("GET", "/?list-type=2&prefix=backup-")).toString("utf8");
  return [...xml.matchAll(/<Key>(backup-\d{4}-\d\d-\d\dT\d\d-\d\d-\d\dZ\.ttb)<\/Key>/g)].map((m) => m[1]).sort();
}
/** @param {Date} d */
export const nameFor = (d) => `backup-${d.toISOString().slice(0, 19).replaceAll(":", "-")}Z.ttb`;
