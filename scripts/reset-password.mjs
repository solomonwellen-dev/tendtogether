// For whoever runs the app: gives someone who is locked out a new password. Check who is asking first.
import { randomBytes, scryptSync } from "node:crypto";
import pg from "pg";
const email = process.argv[2]?.trim().toLowerCase();
if (!email) { console.error("Usage: npm run reset-password -- person@example.com"); process.exit(1); }
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const password = randomBytes(9).toString("base64url"), salt = randomBytes(16);
const hash = `${salt.toString("hex")}:${scryptSync(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }).toString("hex")}`;
const { rows } = await db.query("UPDATE users SET password_hash=$2 WHERE email=$1 RETURNING id", [email, hash]);
if (rows[0]) await db.query("DELETE FROM sessions WHERE user_id=$1", [rows[0].id]);
await db.end();
console.log(rows[0] ? `New password: ${password}\nThey have been logged out everywhere.` : "No account uses that email.");
