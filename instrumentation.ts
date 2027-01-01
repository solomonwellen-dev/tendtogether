/** Once a minute, for as long as the server runs: sends due alerts, and makes the nightly backup. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { configured, sendDueAlerts } = await import("./lib/alerts");
  const { iphoneAlertsOn } = await import("./lib/apns");
  const { backUpIfDue, backupsOn } = await import("./lib/backup");
  const every = (ms: number, job: () => Promise<unknown>, failed: string) => {
    let busy = false;
    const run = async () => {
      if (busy) return;
      busy = true;
      try { await job(); } catch (e) { console.error(failed, e); } finally { busy = false; }
    };
    setInterval(run, ms).unref();
    return run;
  };
  if (configured() || iphoneAlertsOn()) every(60_000, () => sendDueAlerts(), "Alert check failed");
  else console.warn("Phone alerts are off: no VAPID or Apple keys are set.");
  // Every 10 minutes, so a failed backup is tried again soon.
  if (backupsOn()) void every(600_000, () => backUpIfDue(), "Backup failed")();
  else console.warn("Backups are off: the BACKUP_ values aren't set.");
}
