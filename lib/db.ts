import pg from "pg";

const g = globalThis as unknown as { pool?: pg.Pool };
export const pool = (g.pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 }));

type Db = Pick<pg.Pool, "query"> | pg.PoolClient;

export async function q<T extends pg.QueryResultRow>(sql: string, params: unknown[] = [], db: Db = pool): Promise<T[]> {
  return (await (db as pg.Pool).query<T>(sql, params)).rows;
}

export async function tx<T>(fn: (db: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    const result = await fn(c);
    await c.query("COMMIT");
    return result;
  } catch (e) {
    await c.query("ROLLBACK");
    throw e;
  } finally {
    c.release();
  }
}

/** Postgres error code. */
export const pgCode = (e: unknown) => (e as { code?: string })?.code;

/** Returns false once `key` has been used `max` times inside the window. */
export async function allow(key: string, max: number, minutes: number) {
  await q("DELETE FROM attempts WHERE created_at < now() - interval '1 day'");
  await q("INSERT INTO attempts (key) VALUES ($1)", [key]);
  const [r] = await q<{ n: number }>(
    "SELECT count(*)::int n FROM attempts WHERE key=$1 AND created_at > now() - make_interval(mins => $2)", [key, minutes]);
  return r.n <= max;
}
