"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { Haptics, NotificationType } from "@capacitor/haptics";
import { PushNotifications } from "@capacitor/push-notifications";

export const isApp = () => Capacitor.isNativePlatform();
export const buzz = (ok: boolean) => { if (isApp()) void Haptics.notification({ type: ok ? NotificationType.Success : NotificationType.Error }).catch(() => {}); };

/** Inside the iPhone app: opens the right page when an alert or an invite link is tapped. */
export function Native() {
  const router = useRouter();
  useEffect(() => {
    if (!isApp()) return;
    const open = (link: unknown) => {
      try { const u = new URL(String(link), location.origin); if (u.origin === location.origin) router.push(u.pathname + u.search); } catch { /* not a link */ }
    };
    const on = [PushNotifications.addListener("pushNotificationActionPerformed", (a) => open(a.notification.data?.url)), App.addListener("appUrlOpen", (e) => open(e.url))];
    return () => { for (const h of on) void h.then((x) => x.remove()); };
  }, [router]);
  return null;
}
const KEY = "iphone-alerts";
let turn = 0; // goes up when alerts are turned off, so a slow answer from Apple can't turn them back on
export const savedToken = () => localStorage.getItem(KEY);
/** Asks permission, then waits for Apple to hand over this phone's alert address. */
export async function iphoneToken(): Promise<string | null> {
  if ((await PushNotifications.requestPermissions()).receive !== "granted") return null;
  const mine = turn;
  let done = (_: string) => {}, fail = (_: Error) => {};
  const token = new Promise<string>((res, rej) => { done = res; fail = rej; });
  const on = await Promise.all([PushNotifications.addListener("registration", (t) => done(t.value)), PushNotifications.addListener("registrationError", (e) => fail(new Error(e.error)))]);
  const timer = setTimeout(() => fail(new Error("Apple didn’t answer")), 15_000);
  try { await PushNotifications.register(); const t = await token; if (mine !== turn) return null; localStorage.setItem(KEY, t); return t; }
  finally { clearTimeout(timer); for (const h of on) void h.remove(); }
}
export async function dropToken() { turn++; localStorage.removeItem(KEY); await PushNotifications.unregister().catch(() => {}); }
export const permission = async () => (await PushNotifications.checkPermissions()).receive;
