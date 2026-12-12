import "server-only";

import type Stripe from "stripe";
import { createAdminClient } from "@/app/lib/supabase/admin";
import { CAMPAIGN_ENDS_AT, trialEndsAt, type SignupPlan } from "@/lib/campaign";
import { recordAmbassadorReferral } from "@/lib/ambassadors";
import { logRefEvent } from "@/lib/data/supabase/ref-events";
import { stripe } from "./server";

// Launch campaign sign-up: on /pro/join the student picks a plan and saves a
// card (or wallet) in Stripe's Payment Element. That confirms a SetupIntent
// for off-session use: nothing is charged now, and the card is charged
// automatically when the campaign ends (lib/campaign.ts). They get a Pro
// trial straight away.
//
// fulfilSetup() runs from the webhook (setup_intent.succeeded), from the page
// once confirmSetup resolves, and from /pro after a redirect (PayPal, bank
// checks). dp_stripe_card_saved (migration 20261225120000) makes it
// idempotent: only the first call grants.

/** The student's Stripe customer, created the first time they open the form. */
export async function stripeCustomerFor(userId: string, email: string | null): Promise<string> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("stripe_customers").select("customer_id").eq("user_id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (data) return data.customer_id as string;

  const customer = await stripe().customers.create(
    { email: email ?? undefined, metadata: { user_id: userId } },
    { idempotencyKey: `customer-${userId}` },
  );
  const { error: e2 } = await admin.from("stripe_customers").insert({ user_id: userId, customer_id: customer.id });
  if (e2) {
    // Another request created it first: use theirs.
    const { data: again } = await admin.from("stripe_customers").select("customer_id").eq("user_id", userId).maybeSingle();
    if (again) return again.customer_id as string;
    throw new Error(e2.message);
  }
  return customer.id;
}

export type FulfilResult = { ok: true; created: boolean } | { ok: false; reason: "not_complete" | "wrong_user" | "not_signup" };

/**
 * Records a succeeded sign-up SetupIntent. `expectedUserId` (from the page)
 * must match the intent's own user; the webhook passes null and trusts the
 * metadata, which only our server sets.
 */
export async function fulfilSetup(intentOrId: string | Stripe.SetupIntent, expectedUserId: string | null): Promise<FulfilResult> {
  // Always re-read from Stripe: the status must come from Stripe, not the caller.
  const intent = await stripe().setupIntents.retrieve(typeof intentOrId === "string" ? intentOrId : intentOrId.id);

  const meta = intent.metadata ?? {};
  if (meta.purpose !== "pro_signup") return { ok: false, reason: "not_signup" };
  const userId = meta.user_id ?? null;
  if (!userId || (expectedUserId !== null && userId !== expectedUserId)) return { ok: false, reason: "wrong_user" };
  if (intent.status !== "succeeded" || !intent.payment_method) return { ok: false, reason: "not_complete" };

  const paymentMethod = typeof intent.payment_method === "string" ? intent.payment_method : intent.payment_method.id;
  const customer = typeof intent.customer === "string" ? intent.customer : intent.customer?.id;
  if (!customer) return { ok: false, reason: "not_complete" };
  const plan: SignupPlan = meta.plan === "until_exams" ? "until_exams" : "monthly";

  // This intent already gave a trial (page and webhook both ran, or Stripe
  // retried a late event): nothing more to do. Without this, a retry of an
  // old intent after the student cancelled and re-joined would count as a new
  // sign-up (and fail on the unique stripe_ref, so Stripe kept retrying).
  const admin = createAdminClient();
  const { data: used, error: usedError } = await admin.from("entitlements").select("id").eq("stripe_ref", intent.id).limit(1);
  if (usedError) throw new Error(usedError.message);
  if (used && used.length > 0) return { ok: true, created: false };
  // Cancelling detaches the card: a late event for a card that's gone must not restart a plan.
  const pm = await stripe().paymentMethods.retrieve(paymentMethod);
  if (!pm.customer) return { ok: false, reason: "not_complete" };

  const { data, error } = await admin.rpc("dp_stripe_card_saved", {
    p_user: userId,
    p_customer: customer,
    p_setup_intent: intent.id,
    p_payment_method: paymentMethod,
    p_plan: plan,
    p_exam_session: plan === "until_exams" ? (meta.exam_session_id ?? null) : null,
    p_trial_ends_at: trialEndsAt(),
  });
  if (error) throw new Error(error.message);
  const created = (data as { created: boolean }).created;

  // Which link brought them (set at checkout from the ?ref= cookie). Never throws.
  if (created && meta.ref) await logRefEvent({ ref: meta.ref, kind: "signup", userId });
  // An ambassador's code from checkout: they're credited (if nobody was before) and the student gets an extra review. Never throws.
  if (created && meta.amb) await recordAmbassadorReferral(userId, meta.amb, "pro", false);

  // The saved method becomes the customer's default, for the charge at campaign end.
  if (created) {
    await stripe().customers.update(customer, { invoice_settings: { default_payment_method: paymentMethod } });
  }
  return { ok: true, created };
}

/** Whether this student has an active campaign sign-up (a cancelled one can join again). */
export async function hasSignedUp(userId: string): Promise<boolean> {
  const { count, error } = await createAdminClient()
    .from("pro_signups")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .in("status", ["card_saved", "action_needed", "charged"]);
  if (error) throw new Error(error.message);
  return (count ?? 0) > 0;
}

export type MySignup = { plan: SignupPlan; examSessionId: string | null; paymentMethodId: string };

/** The student's active campaign sign-up (card saved, not yet charged), or null. */
export async function getActiveSignup(userId: string): Promise<MySignup | null> {
  const { data, error } = await createAdminClient()
    .from("pro_signups")
    .select("plan, exam_session_id, payment_method_id")
    .eq("user_id", userId)
    .eq("status", "card_saved")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data ? { plan: data.plan as SignupPlan, examSessionId: (data.exam_session_id as string | null) ?? null, paymentMethodId: data.payment_method_id as string } : null;
}

/** "Visa ·· 4242", "PayPal", … for the plan card. Null if Stripe can't say. */
export async function describePaymentMethod(paymentMethodId: string): Promise<string | null> {
  try {
    const pm = await stripe().paymentMethods.retrieve(paymentMethodId);
    if (pm.card) return `${pm.card.brand.charAt(0).toUpperCase()}${pm.card.brand.slice(1)} ·· ${pm.card.last4}`;
    return pm.type.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).replace("Paypal", "PayPal");
  } catch {
    return null;
  }
}

/**
 * Cancels a campaign sign-up: out of the counter, nothing (more) charged, the
 * saved card removed from Stripe, and they can join again later.
 *   · a student (Cancel plan on /pro) can cancel before paying: a saved card,
 *     or a payment the bank is holding (that payment is cancelled)
 *   · the admin (`includePaid`, Admin → Pro) can also cancel a paid plan:
 *     a monthly subscription stops at once. Refunds aren't automatic; do
 *     them in the Stripe dashboard.
 * `proUntil`: "now" ends their Stripe Pro straight away; "campaign_end" would
 * keep a trial to the campaign's end. Returns false when there was nothing
 * to cancel.
 */
export async function cancelSignup(userId: string, proUntil: "now" | "campaign_end", { includePaid = false }: { includePaid?: boolean } = {}): Promise<boolean> {
  const admin = createAdminClient();
  const statuses = includePaid ? ["card_saved", "action_needed", "charged"] : ["card_saved", "action_needed"];
  const { data: signup, error } = await admin
    .from("pro_signups")
    .update({ status: "cancelled", updated_at: new Date().toISOString() })
    .eq("user_id", userId)
    .in("status", statuses)
    .select("payment_method_id, payment_intent_id, subscription_id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!signup) return false;

  // End (never lengthen) their Stripe Pro. The entitlements trigger updates is_pro.
  const until = proUntil === "now" ? new Date().toISOString() : CAMPAIGN_ENDS_AT;
  const { error: e2 } = await admin.from("entitlements").update({ expires_at: until }).eq("user_id", userId).eq("source", "stripe").gt("expires_at", until);
  if (e2) throw new Error(e2.message);

  // Best effort from here: the sign-up is already cancelled, so the charge job skips it.
  if (signup.subscription_id) {
    await stripe().subscriptions.cancel(signup.subscription_id as string).catch((e) => console.error("cancel subscription", e));
  }
  if (signup.payment_intent_id) {
    // Only a payment still waiting can be cancelled; a paid one stays paid.
    await stripe().paymentIntents.cancel(signup.payment_intent_id as string).catch(() => {});
  }
  await stripe()
    .paymentMethods.detach(signup.payment_method_id as string)
    .catch((e) => console.error("detach card", e));
  return true;
}

export type SignupRecord = {
  status: "card_saved" | "action_needed" | "charged" | "declined" | "cancelled";
  plan: SignupPlan;
  examSessionId: string | null;
  paymentMethodId: string;
  paymentIntentId: string | null;
  amountCents: number | null;
  subscriptionId: string | null;
};

/** The student's sign-up in any state, for the plan card on /pro. */
export async function getSignup(userId: string): Promise<SignupRecord | null> {
  const { data, error } = await createAdminClient()
    .from("pro_signups")
    .select("status, plan, exam_session_id, payment_method_id, payment_intent_id, amount_cents, subscription_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    status: data.status as SignupRecord["status"],
    plan: data.plan as SignupPlan,
    examSessionId: (data.exam_session_id as string | null) ?? null,
    paymentMethodId: data.payment_method_id as string,
    paymentIntentId: (data.payment_intent_id as string | null) ?? null,
    amountCents: (data.amount_cents as number | null) ?? null,
    subscriptionId: (data.subscription_id as string | null) ?? null,
  };
}
