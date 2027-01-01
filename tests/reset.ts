import { readFile } from "node:fs/promises";
import pg from "pg";
export async function reset(url: string) {
  if (!new URL(url).pathname.endsWith("_test")) throw new Error("The test database name must end in _test, because it gets wiped.");
  const db = new pg.Client({ connectionString: url });
  await db.connect();
  await db.query(await readFile("db/schema.sql", "utf8"));
  await db.query("TRUNCATE users, attempts, front_views, view_salts, backups CASCADE");
  await db.end();
}
