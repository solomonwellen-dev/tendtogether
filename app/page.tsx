import Link from "next/link";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { countVisitor, frontPageVisitor } from "@/lib/stats";
import { getUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { paymentsOn } from "@/lib/stripe";
import { PRICE_CENTS, TRIAL_DAYS } from "@/lib/util";
import { inApp } from "@/lib/in-app";
import { Legal } from "@/components/legal";
import { Ring } from "@/components/ui";
import { Logout } from "@/components/client";
export default async function Home() {
  const u = await getUser();
  if (u) {
    const circles = await q<{ id: string; person: string; mine: boolean }>("SELECT id, person, owner_id=$1 AS mine FROM circles c JOIN members m ON m.circle_id=c.id WHERE m.user_id=$1 ORDER BY m.joined_at", [u.id]);
    if (!circles.length) redirect("/new");
    if (circles.length === 1) redirect(`/c/${circles[0].id}`);
    return <main className="wrap narrow"><h1>Your circles</h1><div className="acts" style={{ flexDirection: "column", margin: "20px 0" }}>{circles.map((c) => <Link key={c.id} className="btn full" href={`/c/${c.id}`}>{c.person}</Link>)}</div>
      {!circles.some((c) => c.mine) && <Link href="/new">Start your own circle</Link>} <Logout /></main>;
  }
  const who = await frontPageVisitor();
  if (who) after(() => countVisitor(who).catch((e) => console.error("Visitor count failed", e)));
  return <div className="home"><main className="in"><div className="top"><b>TendTogether</b><Link href="/login">Log in</Link></div>
    <div className="cols"><div><h1>Caring for Mom shouldn’t fall on one person</h1><p style={{ margin: "18px 0 24px", fontSize: 20 }}>Put every ride, errand and medicine on one list the whole family shares. Anyone can claim a task, and everyone can see what still needs someone.</p><Link className="btn" href="/signup">Start a circle</Link>{paymentsOn() && !(await inApp()) && <p style={{ marginTop: 14 }}>Free for {TRIAL_DAYS} days, no card needed. Then ${PRICE_CENTS / 100} a month for the whole family.</p>}</div>
      <Ring person="Mom" parts={[["Sam", 3, "#2340c4"], ["Ben", 2, "#c23b22"], ["Rosa", 2, "#8a2f8f"], ["nobody yet", 1, "#ffd43b"]].map(([label, n, color], i) => ({ key: i === 3 ? "open" : String(label), label: String(label), n: Number(n), color: String(color) }))} /></div><Legal /></main></div>;
}
