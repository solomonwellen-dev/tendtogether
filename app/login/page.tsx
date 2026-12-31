import Link from "next/link";
import { login } from "@/app/actions/account";
import { ActionForm } from "@/components/action-form";
import { emailOn } from "@/lib/email";
import { isInvite } from "@/lib/util";
export const metadata = { title: "Log in" };
export default async function Page({ searchParams }: { searchParams: Promise<{ join?: string }> }) {
  const { join } = await searchParams, invite = isInvite(join) ? join : "";
  return <main className="wrap narrow"><h1>Log in</h1><ActionForm action={login} submit="Log in" pending="Logging in…"><input type="hidden" name="join" value={invite} />

    <label htmlFor="email">Email</label><input id="email" name="email" type="email" required autoComplete="email" />
    <label htmlFor="password">Password</label><input id="password" name="password" type="password" required autoComplete="current-password" />
  </ActionForm>{emailOn() && <p style={{ marginTop: 20 }}><Link href="/forgot">Forgot your password?</Link></p>}<p style={{ marginTop: 20 }}>New here? <Link href={`/signup${invite && `?join=${invite}`}`}>Create an account</Link></p></main>;
}
