import Stripe from "stripe";

/** Null when payments are not configured. Live keys are refused on purpose while the app is in test mode. */
export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  if (!/^(sk|rk)_test_/.test(key)) throw new Error("TendTogether only accepts Stripe test keys (sk_test_...).");
  return new Stripe(key);
}
export const appUrl = () => (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
/** While this is false, nobody is asked to pay and no trial runs. */
export const paymentsOn = () => !!process.env.STRIPE_SECRET_KEY;
