"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { Share } from "@capacitor/share";
import { dropToken, iphoneToken, isApp, permission, savedToken } from "./native";
import { forgetDevice, forgetIphone, saveDevice, saveIphone, testAlert, testIphone } from "@/app/actions/circle";
import { logout } from "@/app/actions/account";

/** Pulls in what the rest of the family did: every 15 seconds, and whenever the app comes back into view. */
export function Live() {
  const router = useRouter();
  useEffect(() => {
    const go = () => { if (document.visibilityState === "visible") router.refresh(); };
    const t = setInterval(go, 15_000);
    document.addEventListener("visibilitychange", go);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", go); };
  }, [router]);
  return null;
}
export function Nav({ id }: { id: string }) {
  const path = usePathname(), base = `/c/${id}`;
  return <nav aria-label="Main"><ul>{[["", "Tasks"], ["/meds", "Meds"], ["/notes", "Notes"], ["/family", "Family"]].map(([p, name]) =>
    <li key={p}><Link href={base + p} aria-current={path === base + p ? "page" : undefined}>{name}</Link></li>)}</ul></nav>;
}
export function ZoneSelect({ zones }: { zones: string[] }) {
  const ref = useRef<HTMLSelectElement>(null);
  useEffect(() => { const z = Intl.DateTimeFormat().resolvedOptions().timeZone; if (zones.includes(z)) ref.current!.value = z; }, [zones]);
  return <select id="timezone" name="timezone" ref={ref} defaultValue="America/New_York">{zones.map((z) => <option key={z} value={z}>{z.replaceAll("_", " ")}</option>)}</select>;
}
export function Copy({ text }: { text: string }) {
  const [msg, setMsg] = useState("Copy invite");
  const [app, setApp] = useState(false);
  useEffect(() => setApp(isApp()), []);
  if (app) return <button type="button" className="btn full" onClick={() => void Share.share({ text }).catch(() => { /* closed without sharing */ })}>Send invite</button>;
  return <button type="button" className="btn full" aria-live="polite" onClick={async () => {
    try { await navigator.clipboard.writeText(text); setMsg("Copied. Paste it in a text"); } catch { setMsg("Couldn’t copy. Select the link above"); }
  }}>{msg}</button>;
}

const current = async () => (await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription()) ?? null;
type S = "loading" | "unsupported" | "install" | "blocked" | "off" | "on" | "busy";
export function Alerts({ publicKey }: { publicKey: string }) {
  const [s, setS] = useState<S>("loading"), [msg, setMsg] = useState("");
  useEffect(() => { void (async () => {
    if (isApp()) {
      const p = await permission(), t = savedToken();
      if (p === "denied") return setS("blocked");
      // Apple changes these addresses now and then, so refresh ours each time.
      if (p === "granted" && t) { const now = await iphoneToken().catch(() => t); if (now) await saveIphone(now); return setS("on"); }
      return setS("off");
    }
    const ios = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) return setS(ios ? "install" : "unsupported");
    if (Notification.permission === "denied") return setS("blocked");
    setS((await current()) ? "on" : "off");
  })(); }, []);
  const on = async () => {
    setS("busy"); setMsg("");
    try {
      if (isApp()) {
        const t = await iphoneToken();
        if (!t) return setS("blocked");
        if (!(await saveIphone(t))) { await dropToken(); throw new Error("refused"); }
        return setS("on");
      }
      if ((await Notification.requestPermission()) !== "granted") return setS(Notification.permission === "denied" ? "blocked" : "off");
      await navigator.serviceWorker.register("/sw.js");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey }), j = sub.toJSON();
      if (!(await saveDevice({ endpoint: sub.endpoint, p256dh: j.keys!.p256dh, auth: j.keys!.auth }))) { await sub.unsubscribe(); throw new Error("refused"); }
      setS("on");
    } catch { setS("off"); setMsg("Alerts couldn’t be turned on. Check your connection and try again."); }
  };
  const off = async () => { if (isApp()) { const t = savedToken(); if (t) await forgetIphone(t); await dropToken(); setS("off"); return setMsg(""); } const sub = await current(); if (sub) { await forgetDevice(sub.endpoint); await sub.unsubscribe(); } setS("off"); setMsg(""); };
  return <div className="box">
    <p>{s === "install" ? "On iPhone and iPad, add TendTogether to your Home Screen first: tap Share, then Add to Home Screen. Open it from there and come back to this page."
      : s === "unsupported" ? "This browser can’t show alerts. Try Chrome, Edge, Firefox or Safari."
      : s === "blocked" ? isApp() ? "Alerts are turned off for this app. Open your iPhone’s Settings, choose Notifications, find TendTogether and allow them." : "Alerts are blocked for this site. Allow notifications in your browser’s settings, then reload."
      : s === "on" ? "Alerts are on for this device." : "Get an alert at 6 PM the evening before if nobody has claimed a task."}</p>
    {(s === "off" || s === "busy") && <button className="btn full" disabled={s === "busy"} onClick={on}>{s === "busy" ? "Turning on…" : "Turn on alerts"}</button>}
    {s === "on" && <div className="acts"><button className="btn quiet" onClick={async () => {
      setMsg("Sending…"); const t = isApp() ? savedToken() : null, sub = isApp() ? null : await current();
      setMsg((t ? await testIphone(t) : sub && (await testAlert(sub.endpoint))) ? "Sent. It should appear within a few seconds." : "The test didn’t go through. Turn alerts off and on again.");
    }}>Send a test</button><button className="link" onClick={off}>Turn off</button></div>}
    {msg && <p role="status">{msg}</p>}
  </div>;
}
/** Also stops alerts on this device, so the next person using it doesn’t see family details. */
export function Logout() {
  return <button className="link" onClick={async () => {
    try { if (isApp()) { const t = savedToken(); if (t) { await forgetIphone(t); await dropToken(); } } const sub = await current(); if (sub) { await forgetDevice(sub.endpoint); await sub.unsubscribe(); } } catch { /* still log out */ }
    await logout();
  }}>Log out</button>;
}
