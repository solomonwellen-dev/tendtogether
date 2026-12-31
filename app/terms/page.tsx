import { notFound } from "next/navigation";
import { legalReady, operator, supportEmail } from "@/lib/legal";
export const metadata = { title: "Terms" };
export const dynamic = "force-dynamic";
export default function Page() {
  if (!legalReady()) notFound();
  return <main className="wrap narrow doc"><h1>Terms of Use</h1><p className="soft">Last updated December 30, 2026</p>
    <p>These terms are between you and {operator()}. By creating an account you agree to them.</p>
    <h2>Not medical advice</h2><p>TendTogether is a shared list. It doesn’t check doses, warn about interactions or replace a doctor or pharmacist. It only shows what your family records, and alerts can arrive late or not at all. Follow the prescription label. In an emergency, call your local emergency number.</p>
    <h2>Your part</h2><ul><li>Be at least 13 years old, and keep your password private.</li><li>Add only information you’re allowed to share about the person you care for.</li><li>Invite only people you trust. Anyone who joins sees everything in the circle.</li></ul>
    <h2>No abuse</h2><p>We don’t tolerate abusive people or objectionable content: no threats, harassment, hate, sexual content or anything illegal. You can report a note or person and block anyone. We review reports within 24 hours, and we remove content and accounts that break this rule.</p>
    <h2>The service</h2><p>We work to keep TendTogether running but can’t promise it will always be available or free of mistakes. Keep important medical information somewhere else too. You can delete your account at any time.</p>
    <h2>Questions</h2><p>Email <a href={`mailto:${supportEmail()}`}>{supportEmail()}</a>.</p></main>;
}
