import Link from "next/link";
import { forgotPassword } from "@/app/actions/account";
import { ActionForm } from "@/components/action-form";
export const metadata = { title: "Reset your password" };
export default function Page() {
  return <main className="wrap narrow"><h1>Reset your password</h1><p style={{ marginTop: 12 }}>Enter the email you signed up with, and we’ll send you a link.</p>
    <ActionForm action={forgotPassword} submit="Send link" pending="Sending…"><label htmlFor="email">Email</label><input id="email" name="email" type="email" required autoComplete="email" /></ActionForm>
    <p style={{ marginTop: 20 }}><Link href="/login">Back to log in</Link></p></main>;
}
