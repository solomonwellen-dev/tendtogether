import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { q } from "@/lib/db";

import { isId } from "@/lib/util";

export async function POST(req: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return new Response("Payments are not configured", { status: 503 });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await req.text(), req.headers.get("stripe-signature") ?? "", secret);
  } catch {
    return new Response("Bad signature", { status: 400 });
  }

  if (event.type === "checkout.session.completed") {
    const s = event.data.object;
    const customer = typeof s.customer === "string" ? s.customer : s.customer?.id;
    if (s.mode === "subscription" && isId(s.client_reference_id) && customer) {
      await q("UPDATE circles SET plan='family', stripe_customer_id=$2 WHERE id=$1", [s.client_reference_id, customer]);
    }
  } else if (event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
    const sub = event.data.object;
    const customer = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
    // past_due keeps access while Stripe retries the card.
    const active = event.type !== "customer.subscription.deleted" && ["active", "trialing", "past_due"].includes(sub.status);
    await q("UPDATE circles SET plan=$2 WHERE stripe_customer_id=$1", [customer, active ? "family" : "free"]);
  }
  return Response.json({ received: true });
}
