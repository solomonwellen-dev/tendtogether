import { addNote, deleteNote, reportNote } from "@/app/actions/circle";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/ui";
import { TrialNote } from "@/components/trial";
import { paused } from "@/lib/trial";
import { requireMember } from "@/lib/auth";
import { getMembers } from "@/lib/data";
import { q } from "@/lib/db";
import { clockAt, dayName, today } from "@/lib/util";
export const metadata = { title: "Notes" };
export default async function Notes({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { user, circle } = await requireMember(id), now = today(circle.timezone);
  const [members, notes] = await Promise.all([getMembers(id), q<{ id: string; user_id: string | null; name: string | null; body: string; created_at: Date }>(
    "SELECT n.id, user_id, u.name, body, n.created_at FROM notes n LEFT JOIN users u ON u.id=user_id WHERE circle_id=$1 AND NOT EXISTS (SELECT 1 FROM blocks b WHERE b.user_id=$2 AND b.blocked_id=n.user_id) AND NOT EXISTS (SELECT 1 FROM reports r WHERE r.note_id=n.id AND r.reporter_id=$2) ORDER BY n.created_at DESC LIMIT 100", [id, user.id])]);
  return <><header><div className="wrap"><div className="top"><b>{circle.person}</b><span>{user.name}</span></div></div></header><main className="wrap"><TrialNote c={circle} /><h1 style={{ margin: "28px 0 4px" }}>Family notes</h1>
    {!paused(circle) && <ActionForm action={addNote.bind(null, id)} submit="Post note" pending="Posting…"><label htmlFor="body">Share an update</label><textarea id="body" name="body" rows={3} required maxLength={2000} placeholder={`How is ${circle.person} doing?`} /></ActionForm>}
    <ul className="list" style={{ marginTop: 20 }}>{notes.map((n) => <li key={n.id} className="note"><Avatar m={members.find((m) => m.id === n.user_id)} name={n.name} /><div className="grow"><p><b>{n.name ?? "Someone"}</b> <span className="soft">{dayName(today(circle.timezone, n.created_at), now)}, {clockAt(n.created_at, circle.timezone)}</span></p><p style={{ whiteSpace: "pre-wrap" }}>{n.body}</p>
      {n.user_id !== user.id && <ActionForm action={reportNote.bind(null, id, n.id)} submit="Report" pending="Reporting…" button="link" label={`Report note by ${n.name ?? "someone"}`} confirm="Report this note? It will be hidden from you, and we’ll review it." />}
      {n.user_id === user.id && <ActionForm action={deleteNote.bind(null, id, n.id)} submit="Delete" pending="Deleting…" button="link" confirm="Delete this note for everyone?" />}</div></li>)}</ul></main></>;
}
