import Link from "next/link";
import { resetPassword } from "@/app/actions/account";
import { ActionForm } from "@/components/action-form";
export const metadata = { title: "Choose a new password", robots: { index: false }, referrer: "no-referrer" as const };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <main className="wrap narrow"><h1>Choose a new password</h1><p style={{ marginTop: 12 }}>This logs you out on every other device.</p>
    <ActionForm action={resetPassword.bind(null, token)} submit="Save password" pending="Saving…"><label htmlFor="password">New password (10 characters or more)</label><input id="password" name="password" type="password" required minLength={10} autoComplete="new-password" /></ActionForm>
    <p style={{ marginTop: 20 }}><Link href="/forgot">Ask for a new link</Link></p></main>;
}
