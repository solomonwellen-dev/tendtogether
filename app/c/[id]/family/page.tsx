import { deleteCircle, manageBilling, newInvite, removeMember, reportPerson, setBlocked, stopInvite, upgrade } from "@/app/actions/circle";
import { ActionForm } from "@/components/action-form";
import { Alerts, Copy, Logout } from "@/components/client";
import { DeleteAccount } from "@/components/delete-account";
import { Ranking } from "@/components/ranking";
import { Avatar } from "@/components/ui";
import { requireMember } from "@/lib/auth";
import { getMembers, getRanking, getTasks } from "@/lib/data";
import { configured } from "@/lib/alerts";
import { iphoneAlertsOn } from "@/lib/apns";
import { q } from "@/lib/db";
import { inApp } from "@/lib/in-app";
import { Legal } from "@/components/legal";
import { trialDays } from "@/lib/trial";
import { appUrl, paymentsOn } from "@/lib/stripe";
import { COLORS, PRICE_CENTS, dayName, possessive, today } from "@/lib/util";
export const metadata = { title: "Family" };
export default async function Family({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ paid?: string; rank?: string }> }) {
  const { id } = await params, { user, circle } = await requireMember(id), { paid, rank } = await searchParams, allTime = rank === "all";
  const [members, tasks, ranking, app, blocked] = await Promise.all([getMembers(id), getTasks(circle), getRanking(circle, allTime), inApp(), q<{ blocked_id: string }>("SELECT blocked_id FROM blocks WHERE user_id=$1", [user.id]).then((r) => r.map((b) => b.blocked_id))]);
  const count = (m: string) => tasks.filter((t) => t.claimed_by === m).length, top = Math.max(1, ...members.map((m) => count(m.id)));
  const owner = user.id === circle.owner_id, live = circle.invite_token && circle.invite_expires! > new Date(), link = `${appUrl()}/join/${circle.invite_token}`;
  const price = `$${PRICE_CENTS / 100} a month`, pays = paymentsOn(), days = trialDays(circle), full = days === 0, ownerName = members.find((m) => m.id === circle.owner_id)?.name;
  return <><header><div className="wrap"><div className="top"><b>{circle.person}</b><span>{user.name}</span></div></div></header><main className="wrap"><Ranking rows={ranking} allTime={allTime} me={user.id} base={`/c/${id}/family`} />
    <h2>Who’s doing what</h2>
    <ul className="list">{members.map((m) => <li key={m.id}><div className="row"><Avatar m={m} /><b className="grow">{m.name}{m.id === user.id ? " (you)" : ""}</b><span>{count(m.id)} task{count(m.id) === 1 ? "" : "s"}</span></div><div className="bar" style={{ marginBottom: owner && m.id !== user.id ? 0 : 18 }}><i style={{ width: `${(count(m.id) / top) * 100}%`, background: COLORS[m.color % COLORS.length] }} /></div>
      {owner && m.id !== user.id && <ActionForm action={removeMember.bind(null, id, m.id)} submit="Remove" pending="Removing…" button="link" label={`Remove ${m.name}`} confirm={`Remove ${m.name}? They’ll lose access, and their unfinished tasks will need someone.`} />}
      {m.id !== user.id && <details className="more"><summary>{blocked.includes(m.id) ? `${m.name} is blocked` : `Report or block ${m.name}`}</summary><div className="box">
        <ActionForm action={reportPerson.bind(null, id, m.id)} submit="Send report" pending="Sending…" button="btn quiet full"><label htmlFor={`r-${m.id}`}>What happened?</label><textarea id={`r-${m.id}`} name="why" rows={3} maxLength={1000} required /></ActionForm>
        <p className="soft" style={{ marginTop: 16 }}>Blocking hides their notes from you. You’ll still see shared tasks and medicines, so nothing is missed.</p>
        <ActionForm action={setBlocked.bind(null, id, m.id, !blocked.includes(m.id))} submit={blocked.includes(m.id) ? `Unblock ${m.name}` : `Block ${m.name}`} pending="Saving…" button="btn quiet full" /></div></details>}</li>)}</ul>
    <p className="soft">Counts unfinished tasks and those finished in the last two weeks.</p>
    <h2>Invite family</h2><div className="box">{full ? <p>Invites are paused until the family plan is on.</p>
      : live ? <><p>Text this link to family. Anyone who has it can join and see everything here, until {dayName(today(circle.timezone, circle.invite_expires!), today(circle.timezone))}.</p><p className="code">{link}</p><Copy text={`Help me care for ${circle.person}. Join our family list on TendTogether: ${link}`} /><ActionForm action={stopInvite.bind(null, id)} submit="Turn off this link" pending="Turning off…" button="link" /></>
      : <><p>Create a private link and text it to your family. It works for 7 days.</p><ActionForm action={newInvite.bind(null, id)} submit="Create invite link" pending="Creating…" /></>}</div>
    <h2>Alerts on this device</h2>{(app ? iphoneAlertsOn() : configured()) ? <Alerts publicKey={process.env.VAPID_PUBLIC_KEY ?? ""} /> : <p className="box">Alerts aren’t set up yet.</p>}
    {pays && (!app || circle.plan === "family") && <section id="plan"><h2>Family plan</h2><div className="box">{circle.plan === "family" ? <><p>Your family plan is on. Everyone can join.</p>{owner && <ActionForm action={manageBilling.bind(null, id)} submit="Manage or cancel" pending="Opening…" button="btn quiet full" />}</>
      : paid ? <p>Payment received. Your plan turns on once Stripe confirms it, usually within a minute.</p>
      : <><p>{days ? `Your free trial has ${days} day${days === 1 ? "" : "s"} left.` : "Your free trial has ended. Nothing has been deleted."} After the trial it’s {price} for the whole family, however many join. Cancel anytime.</p>
        {owner ? <ActionForm action={upgrade.bind(null, id)} submit={`Subscribe for ${price}`} pending="Opening checkout…" /> : <p className="soft">{ownerName} started this circle and can turn on the plan.</p>}</>}</div></section>}
    <h2>Your account</h2><p>Signed in as {user.email}</p><Logout />
    {owner ? <ActionForm action={deleteCircle.bind(null, id)} submit="Delete this circle" pending="Deleting…" button="link" confirm={`Delete ${possessive(circle.person)} circle? Every task, medicine and note is erased for everyone. This can’t be undone.`} />
      : <ActionForm action={removeMember.bind(null, id, user.id)} submit="Leave this circle" pending="Leaving…" button="link" confirm="Leave this circle? Your unfinished tasks will need someone else." />}<DeleteAccount /><Legal /></main></>;
}
