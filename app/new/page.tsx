import { createCircle } from "@/app/actions/circle";
import { ActionForm } from "@/components/action-form";
import { ZoneSelect } from "@/components/client";
import { DeleteAccount } from "@/components/delete-account";
import { requireUser } from "@/lib/auth";
export const metadata = { title: "Start a circle" };
export default async function Page() {
  const u = await requireUser();
  return <main className="wrap narrow"><h1>Who are you caring for, {u.name}?</h1><ActionForm action={createCircle} submit="Start the circle" pending="Starting…">
    <label htmlFor="person">Their name</label><input id="person" name="person" required maxLength={40} placeholder="Mom" autoComplete="off" />
    <label htmlFor="timezone">Their time zone</label><ZoneSelect zones={Intl.supportedValuesOf("timeZone")} />
  </ActionForm><p className="soft" style={{ marginTop: 16 }}>Were you invited by family? Open the link they sent you instead.</p><DeleteAccount /></main>;
}
