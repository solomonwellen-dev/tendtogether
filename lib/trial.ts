import { paymentsOn } from "./stripe";
import type { Circle } from "./auth";
/** null = nothing to say: payments are off, or the family already pays. Otherwise whole days left, 0 once it has ended. */
export function trialDays(c: Circle, now = Date.now()): number | null {
  if (!paymentsOn() || c.plan === "family" || !c.trial_ends) return null;
  return Math.max(0, Math.ceil((c.trial_ends.getTime() - now) / 864e5));
}
export const paused = (c: Circle) => trialDays(c) === 0;
