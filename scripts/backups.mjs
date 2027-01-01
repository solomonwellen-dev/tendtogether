// npm run backups                     lists the saved copies
// npm run backups -- check [name]     opens one (the newest if no name) and counts what's inside
// npm run backups -- restore <name>   puts one into the EMPTY database at DATABASE_URL
import { readFile } from "node:fs/promises";
import pg from "pg";
import { TABLES, backupsOn, get, list, unlock } from "./backup-core.mjs";
const [what = "list", given] = process.argv.slice(2);
const stop = (m) => { console.error(m); process.exit(1); };
if (!backupsOn()) stop("Backups are off. Set the BACKUP_ values first (see .env.example).");
const names = await list();
if (what === "list") { console.log(names.join("\n") || "No backups yet."); process.exit(0); }
if (what === "restore" && !given) stop("Say which backup to restore. Run \"npm run backups\" to see them.");
const name = given ?? names.at(-1);
if (!name || !names.includes(name)) stop("There's no backup with that name.");
const { madeAt, tables } = JSON.parse(await unlock(await get(name)));
console.log(`${name}, made ${madeAt}`);
console.table(Object.fromEntries(TABLES.map((t) => [t, tables[t]?.length ?? 0])));
if (what === "restore") {
  const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  await db.query(await readFile(new URL("../db/schema.sql", import.meta.url), "utf8"));
  await db.query("BEGIN");
  await db.query("LOCK TABLE users IN EXCLUSIVE MODE");
  if ((await db.query("SELECT 1 FROM users LIMIT 1")).rowCount) stop("That database already has people in it, so nothing was changed. Restore into a new, empty one.");
  for (const t of TABLES) if (tables[t]?.length) {
    // Only columns the backup has, so ones added since then get their defaults.
    const cols = Object.keys(tables[t][0]).map((c) => `"${c.replaceAll('"', '""')}"`).join(",");
    await db.query(`INSERT INTO ${t} (${cols}) SELECT ${cols} FROM json_populate_recordset(null::${t}, $1::json)`, [JSON.stringify(tables[t])]);
  }
  await db.query("COMMIT");
  await db.end();
  console.log("Restored. Everyone will need to log in again.");
} else if (what !== "check") stop("Use list, check or restore.");
