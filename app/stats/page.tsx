import { notFound } from "next/navigation";
import { openStats } from "@/app/actions/stats";
import { ActionForm } from "@/components/action-form";
import { Live } from "@/components/client";
import { DayStart } from "@/components/day-start";
import { getStats, mayView, statsOn } from "@/lib/stats";
import { dayName } from "@/lib/util";
export const metadata = { title: "Stats", robots: { index: false } };
export const dynamic = "force-dynamic";
const people = (n: number) => (n === 1 ? "1 person" : `${n} people`);
export default async function Page() {
  if (!statsOn()) notFound();
  if (!(await mayView())) return <main className="wrap narrow"><h1>Stats</h1><p style={{ marginTop: 12 }}>This page is only for whoever runs TendTogether.</p>
    <ActionForm action={openStats} submit="Open stats" pending="Opening…"><label htmlFor="password">Stats password</label><input id="password" name="password" type="password" required autoComplete="current-password" /></ActionForm></main>;
  const s = await getStats(), today = s.days[0], sum = (k: "visitors" | "signups") => s.days.reduce((a, d) => a + d[k], 0);
  const late = s.backup === null || s.backup > 36;
  const tile = (label: string, n: number | string, more: string) => <div className="tile"><dt>{label}</dt><dd><b>{n}</b><span className="soft">{more}</span></dd></div>;
  return <><header><div className="wrap"><div className="top"><b>TendTogether</b><span>Stats</span></div><h1 style={{ marginTop: 14 }}>{s.online ? `${people(s.online)} on right now` : "Nobody is on right now"}</h1><p style={{ marginTop: 8 }}>Signed-in people active in the last 3 minutes. Updates by itself.</p></div></header>
    <main className="wrap">{s.reports > 0 && <p className="say">{s.reports === 1 ? "1 report is" : `${s.reports} reports are`} waiting for you. Aim to review within 24 hours.</p>}
      {s.backupsOn && late && <p className="say">{s.backup === null ? "No backup has been saved yet." : `The last backup was ${Math.round(s.backup / 24)} days ago.`} If this is still here tomorrow, something is wrong.</p>}
      <h2>Today</h2><dl className="tiles">{tile("Front page visitors", today.visitors, `${sum("visitors")} over 7 days`)}{tile("New sign-ups", today.signups, `${sum("signups")} over 7 days`)}{tile("Used the app", today.active, `${people(s.week)} over 7 days`)}</dl>
      <h2>All time</h2><dl className="tiles">{tile("Accounts", s.people, "people")}{tile("Families", s.families, `${s.shared} with 2 or more people`)}{tile("Came back after a week", s.old ? `${s.back} of ${s.old}` : "–", s.old ? "people who joined 7 or more days ago" : "Nobody joined that long ago yet")}</dl>
      <h2>Last 7 days</h2><table className="days"><thead><tr><th scope="col">Day</th><th scope="col">Visitors</th><th scope="col">Sign-ups</th><th scope="col">Used app</th></tr></thead>
        <tbody>{s.days.map((d) => <tr key={d.day}><th scope="row">{dayName(d.day, today.day).replace(/^(\w{3})\w*, /, "$1, ")}</th><td>{d.visitors}</td><td>{d.signups}</td><td>{d.active}</td></tr>)}</tbody></table>
      <p className="soft" style={{ marginTop: 16 }}>Someone who visits on two days counts twice in the 7-day visitor total. Most robots are left out, but not all. <DayStart /></p>
      <p className="soft" style={{ marginTop: 8 }}>{!s.backupsOn ? "Nightly backups are off." : !late && `Last backup: ${s.backup! < 1 ? "less than an hour" : s.backup === 1 ? "1 hour" : `${s.backup} hours`} ago.`}</p></main><Live /></>;
}
