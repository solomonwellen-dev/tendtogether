// For whoever runs the app: read reports and act on them.
//   npm run reports                      list what needs a look
//   npm run reports -- done <report>     mark it handled
//   npm run reports -- delete-note <report>
//   npm run reports -- lock-out <report> log the person out, take them out of every circle they joined, and stop them logging in
import { randomBytes } from "node:crypto";
import pg from "pg";
const [cmd, id] = process.argv.slice(2), db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
try {
  if (!cmd) {
    const { rows } = await db.query("SELECT r.id, r.created_at, u.name AS about, r.note_id IS NOT NULL AS is_note, r.body FROM reports r LEFT JOIN users u ON u.id=about_id WHERE handled_at IS NULL ORDER BY r.created_at");
    if (!rows.length) console.log("No reports waiting.");
    for (const r of rows) console.log(`\n${r.id}  ${r.created_at.toISOString()}\n${r.is_note ? "Note by" : "About"} ${r.about ?? "a deleted account"}:\n  ${r.body.replaceAll("\n", "\n  ")}`);
  } else {
    const { rows: [r] } = await db.query("SELECT * FROM reports WHERE id::text=$1", [id]);
    if (!r) throw new Error("No report has that id.");
    await db.query("BEGIN");
    if (cmd === "delete-note") await db.query("DELETE FROM notes WHERE id=$1", [r.note_id]);
    else if (cmd === "lock-out") {
      await db.query("UPDATE users SET password_hash=$2, email='locked-' || id || '@invalid' WHERE id=$1", [r.about_id, `${randomBytes(16).toString("hex")}:${randomBytes(64).toString("hex")}`]);
      await db.query("UPDATE tasks SET claimed_by=NULL, alerted_at=NULL WHERE claimed_by=$1 AND done_at IS NULL", [r.about_id]);
      for (const t of ["sessions", "push_subs", "iphones", "password_resets"]) await db.query(`DELETE FROM ${t} WHERE user_id=$1`, [r.about_id]);
      await db.query("DELETE FROM members m USING circles c WHERE c.id=m.circle_id AND m.user_id=$1 AND c.owner_id<>$1", [r.about_id]);
    } else if (cmd !== "done") throw new Error("Use done, delete-note or lock-out.");
    await db.query("UPDATE reports SET handled_at=now() WHERE id=$1", [r.id]);
    await db.query("COMMIT");
    console.log("Done.");
  }
} catch (e) { console.error(e.message); process.exitCode = 1; } finally { await db.end(); }
