import Link from "next/link";
import { signup } from "@/app/actions/account";
import { ActionForm } from "@/components/action-form";
import { legalReady } from "@/lib/legal";
import { isInvite } from "@/lib/util";
export const metadata = { title: "Create your account" };
export default async function Page({ searchParams }: { searchParams: Promise<{ join?: string }> }) {
  const { join } = await searchParams, invite = isInvite(join) ? join : "";
  return <main className="wrap narrow"><h1>Create your account</h1><ActionForm action={signup} submit="Create account" pending="Creating…"><input type="hidden" name="join" value={invite} />
    <label htmlFor="name">Your first name</label><input id="name" name="name" required maxLength={40} autoComplete="given-name" />
    <label htmlFor="email">Email</label><input id="email" name="email" type="email" required autoComplete="email" />
    <label htmlFor="password">Password (10 characters or more)</label><input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" />
    {legalReady() && <p className="soft" style={{ marginTop: 14 }}>By creating an account you agree to the <Link href="/terms">Terms</Link> and <Link href="/privacy">Privacy Policy</Link>. Abusive content isn’t allowed.</p>}
  </ActionForm><p style={{ marginTop: 20 }}>Have an account? <Link href={`/login${invite && `?join=${invite}`}`}>Log in</Link></p></main>;
}
