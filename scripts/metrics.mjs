import pg from "pg";
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const { rows } = await db.query(`SELECT
  (SELECT count(*)::int FROM users) AS signups,
  (SELECT count(*)::int FROM circles) AS circles,
  (SELECT count(*)::int FROM (SELECT 1 FROM members GROUP BY circle_id HAVING count(*) > 1) x) AS circles_with_two_or_more_people,
  (SELECT count(DISTINCT circle_id)::int FROM tasks WHERE done_at IS NOT NULL) AS circles_that_finished_a_task,
  (SELECT count(*)::int FROM users u WHERE EXISTS (SELECT 1 FROM visits v WHERE v.user_id=u.id AND v.day >= u.created_at::date + 7)) AS people_back_after_7_days,
  (SELECT count(*)::int FROM circles WHERE plan='family') AS paying_circles`);
console.table(rows[0]);
await db.end();
