import Link from "next/link";
import type { getRanking } from "@/lib/data";
import { Avatar } from "./ui";

export function Ranking({ rows, allTime, me, base }: { rows: Awaited<ReturnType<typeof getRanking>>; allTime: boolean; me: string; base: string }) {
  const any = rows.some((r) => r.n > 0);
  return <section aria-labelledby="rank"><h1 id="rank" style={{ margin: "28px 0 16px" }}>Most tasks done</h1>
    <div className="seg">{[["This month", base, !allTime], ["All time", `${base}?rank=all`, allTime]].map(([name, href, on]) =>
      <Link key={String(name)} href={String(href)} scroll={false} aria-current={on ? "true" : undefined}>{name}</Link>)}</div>
    {any ? <ol className="list">{rows.map((r) => <li key={r.id} className={`task row ${r.n && r.place === 1 ? "first" : ""}`}>
        <b className="place" aria-label={r.n ? `Place ${r.place}` : "Not ranked yet"}>{r.n ? r.place : "–"}</b><Avatar m={r.member} /><b className="grow">{r.member.name}{r.id === me ? " (you)" : ""}</b><span>{r.n} done</span></li>)}</ol>
      : <p className="box">{allTime ? "No finished tasks yet." : "No finished tasks yet this month."} Tap Done on a task and it counts here.</p>}
  </section>;
}
