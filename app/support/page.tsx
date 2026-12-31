import Link from "next/link";
import { notFound } from "next/navigation";
import { legalReady, supportEmail } from "@/lib/legal";
export const metadata = { title: "Help" };
export const dynamic = "force-dynamic";
export default function Page() {
  if (!legalReady()) notFound();
  return <main className="wrap narrow doc"><h1>Help</h1>
    <h2>Invite my family</h2><p>Open the Family tab, create an invite link and send it to them. It works for 7 days.</p>
    <h2>Alerts aren’t arriving</h2><p>Open the Family tab and send a test. If nothing appears, check that notifications are allowed for TendTogether in your phone’s settings.</p>
    <h2>Someone is being abusive</h2><p>Under Family, choose “Report or block”. You can also report a single note. We review reports within 24 hours.</p>
    <h2>Delete my account</h2><p>Open the Family tab and choose “Delete my account” at the bottom. If you started a circle, delete the circle first.</p>
    <h2>Contact us</h2><p>Email <a href={`mailto:${supportEmail()}`}>{supportEmail()}</a>.</p><p><Link href="/privacy">Privacy Policy</Link> and <Link href="/terms">Terms of Use</Link></p></main>;
}
