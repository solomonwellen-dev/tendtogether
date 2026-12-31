import { addMed, deleteMed, giveMed, undoMed } from "@/app/actions/circle";
import { ActionForm } from "@/components/action-form";
import { Avatar } from "@/components/ui";
import { TrialNote } from "@/components/trial";
import { paused } from "@/lib/trial";
import { requireMember } from "@/lib/auth";
import { getMembers } from "@/lib/data";
import { q } from "@/lib/db";
import { clock, clockAt, today } from "@/lib/util";
export const metadata = { title: "Medicines" };
export default async function Meds({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { user, circle } = await requireMember(id), now = today(circle.timezone);
  const [members, meds] = await Promise.all([getMembers(id), q<{ id: string; name: string; at: string; given_by: string | null; given_at: Date | null; giver: string | null }>(
    `SELECT m.id, m.name, to_char(at,'HH24:MI') AS at, given_by, given_at, u.name AS giver FROM meds m LEFT JOIN doses d ON d.med_id=m.id AND d.day=$2 LEFT JOIN users u ON u.id=d.given_by
     WHERE circle_id=$1 ORDER BY m.at, lower(m.name)`, [id, now])]);
  return <><header><div className="wrap"><div className="top"><b>{circle.person}</b><span>{user.name}</span></div></div></header><main className="wrap"><TrialNote c={circle} /><h1 style={{ margin: "28px 0 16px" }}>Today’s medicines</h1>
    {meds.length ? <ul className="list">{meds.map((m) => <li key={m.id} className="task"><div className="row">{m.given_at && <Avatar m={members.find((x) => x.id === m.given_by)} name={m.giver} />}<div className="grow"><b>{m.name}</b>
      <p className="soft">{m.given_at ? `Given by ${m.given_by === user.id ? "you" : m.giver ?? "someone"} at ${clockAt(m.given_at, circle.timezone)}` : `Due at ${clock(m.at)}`}</p></div></div>
      {!m.given_at ? <div className="acts"><ActionForm action={giveMed.bind(null, id, m.id, now)} submit="Given" pending="Saving…" button="btn" label={`Given: ${m.name}, ${clock(m.at)}`} />
        <ActionForm action={deleteMed.bind(null, id, m.id)} submit="Remove" pending="Removing…" button="link" label={`Remove: ${m.name}, ${clock(m.at)}`} confirm={`Stop tracking ${m.name} for everyone?`} /></div>
        : m.given_by === user.id && <div className="acts"><ActionForm action={undoMed.bind(null, id, m.id)} submit="Undo" pending="Undoing…" button="btn quiet" label={`Undo: ${m.name}, ${clock(m.at)}`} confirm={`Was ${m.name} not given? This tells everyone it’s still due.`} /></div>}</li>)}</ul>
      : <p className="box">No medicines yet. Add each one below, and the family can check it off once it’s given.</p>}
    <p className="soft">The list starts fresh each day. It only shows what your family records, so follow the prescription label and ask a pharmacist if you’re unsure.</p>
    {!paused(circle) && <><h2>Add a medicine</h2><ActionForm action={addMed.bind(null, id)} submit="Add medicine" pending="Adding…"><label htmlFor="med">Name and dose</label><input id="med" name="med" required maxLength={80} autoComplete="off" />
      <label htmlFor="medtime">Time due</label><input id="medtime" name="medtime" type="time" required /><p className="soft" style={{ marginTop: 8 }}>For more than one dose a day, add it once for each time.</p></ActionForm></>}</main></>;
}
