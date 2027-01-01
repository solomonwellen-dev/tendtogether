import { KEEP_DAYS, TABLES, backupsOn, get, list, lock, nameFor, put, remove, unlock } from "../scripts/backup-core.mjs";
import { q, tx } from "./db";
export { backupsOn };

/**
 * Saves a locked copy of the database once a day, soon after 09:00 UTC (the small hours in the US).
 * If one was missed, it is made as soon as the server is back. Returns the file name, or null if none was due.
 */
export async function backUpIfDue(now = new Date()): Promise<string | null> {
  const name = await tx(async (db) => {
    await db.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"); // every table as it was at one moment
    const [turn] = await q<{ ok: boolean }>("SELECT pg_try_advisory_xact_lock(84021) AS ok", [], db); // one server at a time
    if (!turn.ok) return null;
    const since = new Date(now); since.setUTCHours(9, 0, 0, 0);
    if (since > now) since.setUTCDate(since.getUTCDate() - 1);
    if ((await q("SELECT 1 FROM backups WHERE made_at >= $1", [since], db)).length) return null;

    const tables: Record<string, number> = {}, parts: string[] = [];
    for (const t of TABLES) {
      const rows = await q<{ r: string }>(`SELECT row_to_json(x)::text AS r FROM ${t} x`, [], db);
      tables[t] = rows.length; parts.push(`${JSON.stringify(t)}:[${rows.map((r) => r.r).join(",")}]`);
    }
    const text = `{"version":1,"madeAt":${JSON.stringify(now.toISOString())},"tables":{${parts.join(",")}}}`, file = await lock(text), name = nameFor(now);
    await put(name, file);
    if ((await unlock(await get(name))) !== text) throw new Error("The saved backup doesn't match"); // read it back, so "saved" means it can be opened
    await db.query("INSERT INTO backups (name, made_at, bytes) VALUES ($1,$2,$3)", [name, now, file.length]);
    console.log(`Backup saved: ${name}, ${file.length} bytes, ${Object.values(tables).reduce((a, b) => a + b, 0)} rows.`);
    return name;
  });
  if (name) {
    const oldest = nameFor(new Date(now.getTime() - KEEP_DAYS * 86400_000));
    for (const old of await list()) if (old < oldest) await remove(old);
    await q("DELETE FROM backups WHERE made_at < $1", [new Date(now.getTime() - KEEP_DAYS * 86400_000)]);
  }
  return name;
}
