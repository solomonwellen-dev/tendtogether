import Link from "next/link";
import type { Circle } from "@/lib/auth";
import { inApp } from "@/lib/in-app";
import { trialDays } from "@/lib/trial";
/** Shown in the last week of the trial and after it ends. */
export async function TrialNote({ c }: { c: Circle }) {
  const d = trialDays(c), app = await inApp();
  if (d === null || d > 7 || (d && app)) return null;
  return <p className="say">{d ? `Your free trial ends in ${d} day${d === 1 ? "" : "s"}.` : "Your free trial has ended. You can still see everything and check off medicines. Adding and claiming are paused."} {!app && <Link href={`/c/${c.id}/family#plan`}>See the family plan</Link>}</p>;
}
