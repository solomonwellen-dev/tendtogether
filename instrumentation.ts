/** Checks once a minute for tasks that need an alert, for as long as the server runs. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { configured, sendDueAlerts } = await import("./lib/alerts");
  const { iphoneAlertsOn } = await import("./lib/apns");
  if (!configured() && !iphoneAlertsOn()) return console.warn("Phone alerts are off: no VAPID or Apple keys are set.");
  let busy = false;
  setInterval(async () => {
    if (busy) return;
    busy = true;
    try { await sendDueAlerts(); } catch (e) { console.error("Alert check failed", e); } finally { busy = false; }
  }, 60_000).unref();
}
