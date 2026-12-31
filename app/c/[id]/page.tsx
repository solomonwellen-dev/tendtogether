import { addTask, claimTask, deleteTask, dropTask, finishTask } from "@/app/actions/circle";
import { ActionForm } from "@/components/action-form";
import { Avatar, Ring, ringParts } from "@/components/ui";
import { TrialNote } from "@/components/trial";
import { paused } from "@/lib/trial";
import { requireMember } from "@/lib/auth";
import { getMembers, getTasks, type Task } from "@/lib/data";
import { addDays, clock, dayName, today } from "@/lib/util";
export const metadata = { title: "Tasks" };
export default async function Tasks({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, { user, circle } = await requireMember(id);
  const [members, tasks] = await Promise.all([getMembers(id), getTasks(circle)]), now = today(circle.timezone);
  const open = tasks.filter((t) => !t.done), done = tasks.filter((t) => t.done).reverse().slice(0, 15), free = open.filter((t) => !t.claimed_by);
  const soon = free.find((t) => t.day <= addDays(now, 1)), days = [...new Set(open.map((t) => t.day))];
  const card = (t: Task) => {
    const mine = t.claimed_by === user.id;
    return <li key={t.id} className={`task ${t.done ? "done" : t.claimed_by ? "" : "need"}`}>
      <div className="row">{t.claimed_by && <Avatar m={members.find((m) => m.id === t.claimed_by)} name={t.claimer} />}<div className="grow"><b>{t.what}</b>
        <p className="soft">{t.done ? `${dayName(t.day, now)}, done by ${t.claimer ?? "someone"}` : `${clock(t.at)}, ${!t.claimed_by ? "needs someone" : mine ? "you’re on it" : `${t.claimer} is on it`}`}</p></div></div>
      {!t.done && <div className="acts">
        {!t.claimed_by && !paused(circle) && <ActionForm action={claimTask.bind(null, id, t.id)} submit="I’ll do it" pending="Claiming…" button="btn" label={`I’ll do it: ${t.what}`} />}
        {mine && <><details style={{ width: "100%" }}><summary aria-label={`Done: ${t.what}`}>Done</summary><ActionForm action={finishTask.bind(null, id, t.id)} submit="Finish task" pending="Saving…">
          <label htmlFor={`n-${t.id}`}>Anything the family should know? (optional)</label><textarea id={`n-${t.id}`} name="note" rows={3} maxLength={1000} /></ActionForm></details>
          <ActionForm action={dropTask.bind(null, id, t.id)} submit="I can’t make it" pending="Updating…" button="btn quiet" label={`I can’t make it: ${t.what}`} /></>}
        {(!t.claimed_by || mine) && <ActionForm action={deleteTask.bind(null, id, t.id)} submit="Remove" pending="Removing…" button="link" label={`Remove: ${t.what}`} confirm={`Remove “${t.what}” for everyone?`} />}
      </div>}</li>;
  };
  return <><header><div className="wrap"><div className="top"><b>TendTogether</b><span>{user.name}</span></div><div className="hero"><div>
    <h1>{soon ? `${soon.day < now ? "An overdue task" : dayName(soon.day, now)} still needs someone` : free.length ? `${free.length} task${free.length > 1 ? "s" : ""} still need${free.length > 1 ? "" : "s"} someone` : open.length ? "Everything is covered" : `What does ${circle.person} need?`}</h1>
    <p>{soon ? `“${soon.what}” is unclaimed.` : free.length ? "Nothing urgent. Claim one when you can." : open.length ? "Every task has a name on it." : "Add the first task below."}</p></div><Ring person={circle.person} parts={ringParts(members, tasks)} /></div></div></header>
    <main className="wrap"><TrialNote c={circle} />{members.length === 1 && <p className="say">It’s just you so far. Invite your family from the Family tab.</p>}
      {days.map((d) => <section key={d}><h2>{d < now ? `Overdue: ${dayName(d, now)}` : dayName(d, now)}</h2><ul className="list">{open.filter((t) => t.day === d).map(card)}</ul></section>)}
      {!paused(circle) && <><h2>Add a task</h2><ActionForm action={addTask.bind(null, id)} submit="Add task" pending="Adding…"><label htmlFor="what">What’s needed?</label><input id="what" name="what" required maxLength={100} placeholder="Ride to the eye doctor" autoComplete="off" />
        <label htmlFor="day">Day</label><input id="day" name="day" type="date" required min={now} defaultValue={addDays(now, 1)} /><label htmlFor="at">Time (optional)</label><input id="at" name="at" type="time" /></ActionForm></>}
      {done.length > 0 && <><h2>Finished</h2><ul className="list">{done.map(card)}</ul></>}</main></>;
}
