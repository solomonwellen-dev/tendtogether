import Link from "next/link";
import { joinCircle } from "@/app/actions/circle";
import { ActionForm } from "@/components/action-form";
import { getUser } from "@/lib/auth";
import { q } from "@/lib/db";
import { isInvite, possessive } from "@/lib/util";
export const metadata = { title: "Join a circle", robots: { index: false }, referrer: "no-referrer" as const };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, u = await getUser();
  const [c] = isInvite(token) ? await q<{ person: string; owner: string }>("SELECT person, u.name AS owner FROM circles c JOIN users u ON u.id=owner_id WHERE invite_token=$1 AND invite_expires > now()", [token]) : [];
  if (!c) return <main className="wrap narrow"><h1>This invite has expired</h1><p style={{ marginTop: 12 }}>Links work for 7 days. Ask your family to send a new one.</p></main>;
  return <main className="wrap narrow"><h1>Join {possessive(c.person)} circle</h1><p style={{ margin: "12px 0 20px" }}>{c.owner} is using TendTogether to share {possessive(c.person)} care with family. You’ll see tasks, medicines and notes, and can claim tasks yourself.</p>
    {u ? <ActionForm action={joinCircle.bind(null, token)} submit={`Join as ${u.name}`} pending="Joining…" />
      : <><Link className="btn full" href={`/signup?join=${token}`}>Create an account to join</Link><p style={{ marginTop: 16 }}>Have an account? <Link href={`/login?join=${token}`}>Log in</Link></p></>}</main>;
}
