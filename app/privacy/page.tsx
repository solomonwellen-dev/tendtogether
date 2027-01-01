import { notFound } from "next/navigation";
import { legalReady, operator, supportEmail } from "@/lib/legal";
export const metadata = { title: "Privacy" };
export const dynamic = "force-dynamic";
export default function Page() {
  if (!legalReady()) notFound();
  return <main className="wrap narrow doc"><h1>Privacy Policy</h1><p className="soft">Last updated January 1, 2027</p>
    <p>{operator()} runs TendTogether. This page says what we keep, why, and how to erase it.</p>
    <h2>What we keep</h2><ul>
      <li><b>Your account:</b> first name, email and a scrambled form of your password that we can’t read.</li>
      <li><b>What your family adds:</b> the name of the person you care for, tasks, notes, medicine names and times, and who recorded each dose. Some of this is health information.</li>
      <li><b>Alerts:</b> an address for your device, if you turn alerts on.</li>
      <li><b>Use:</b> which days you opened the app and when you were last on, so we can see if it’s useful. Your internet address with recent sign-in attempts, to stop abuse, which is cleared after about a day. A daily count of front page visitors, using a scrambled code that can’t be traced back once the day is over.</li>
      <li><b>Reports:</b> anything you report, with a copy of the reported words.</li></ul>
    <h2>Who can see it</h2><p>Everyone in your circle sees what’s added to it. We look at it only to fix a problem, answer you, act on a report, or follow the law.</p>
    <p>We don’t sell your information, show ads, track you across other apps, or use health information for marketing.</p>
    <h2>Companies that help run it</h2><ul><li>Railway stores the app and its data.</li><li>Apple, Google, Mozilla or Microsoft deliver alerts, which include the task’s name.</li><li>Resend delivers password reset emails.</li><li>Stripe handles payment on the website. We never see your card number.</li></ul>
    <h2>Erasing it</h2><p>In the Family tab, choose “Delete my account”. Your account and login are erased right away. Notes you wrote and tasks you finished stay for your family without your name. Whoever started a circle can delete it, which erases every task, medicine and note in it.</p><p>We keep locked backup copies for 14 days in case something breaks. Anything you erase is gone from those within about two weeks.</p>
    <h2>Children</h2><p>TendTogether isn’t for children under 13. If a child has an account, tell us and we’ll delete it.</p>
    <h2>Your choices</h2><p>To get a copy of your information, correct it or ask a question, email <a href={`mailto:${supportEmail()}`}>{supportEmail()}</a>. If this policy changes in a way that matters, we’ll say so in the app first.</p></main>;
}
