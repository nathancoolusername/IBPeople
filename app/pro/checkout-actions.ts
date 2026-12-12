"use server";

import { cookies } from "next/headers";
import { getCurrentUser } from "@/app/lib/get-current-user";
import { REF_COOKIE, cleanRef } from "@/lib/ref";
import { INVITE_COOKIE } from "@/lib/review/free";
import { ambassadorForCode, parseAmbassadorCode } from "@/lib/ambassadors";
import { checkRateLimit } from "@/app/lib/ratelimit";
import { campaignOpen, monthsUntilExams, type SignupPlan } from "@/lib/campaign";
import { PRO_COMING_SOON } from "@/lib/plans";
import { getProStatus } from "@/lib/data";
import { getExamSessions } from "@/lib/data/supabase/viewer";
import { stripe, stripeConfigured } from "@/lib/stripe/server";
import { fulfilSetup, hasSignedUp, stripeCustomerFor } from "@/lib/stripe/signup";

// /pro/join (components/pro/JoinCheckout.tsx). The form collects the card or
// wallet first; on "Start free" the page calls startSetupAction for a
// SetupIntent, confirms it with Stripe, then finishSetupAction records it.
// The consent text on the page is the student's agreement to the automatic
// charge when the campaign ends (decided 2026-11-29), so keep them in step.

export type StartSetupResult = { ok: true; clientSecret: string } | { ok: false; error: string };

export async function startSetupAction(input: { plan: SignupPlan; examSessionId: string | null }): Promise<StartSetupResult> {
  const user = await getCurrentUser();
  if (!user || user.is_anonymous) return { ok: false, error: "Sign in to join DiplomaPro." };
  if (PRO_COMING_SOON) return { ok: false, error: "DiplomaPro isn't open yet." };
  if (!campaignOpen()) return { ok: false, error: "The launch campaign has ended." };
  if (!stripeConfigured()) return { ok: false, error: "Payments aren't set up yet." };
  if (input.plan !== "monthly" && input.plan !== "until_exams") return { ok: false, error: "Pick a plan." };

  const limited = await checkRateLimit("write", `pro-signup:${user.id}`);
  if (!limited.allowed) return { ok: false, error: limited.error };

  try {
    let examSessionId: string | null = null;
    if (input.plan === "until_exams") {
      const session = (await getExamSessions()).find((s) => s.id === input.examSessionId);
      if (!session || monthsUntilExams(session.firstExamDate) === null) return { ok: false, error: "Pick an exam session that's still ahead." };
      examSessionId = session.id;
    }
    if (await hasSignedUp(user.id)) return { ok: false, error: "You've already joined. Reload the page to see your plan." };
    const pro = await getProStatus();
    if (pro.isPro && pro.plan !== "trial") return { ok: false, error: "You already have DiplomaPro." };

    const customer = await stripeCustomerFor(user.id, user.email ?? null);
    // Which link brought them (?ref=…, remembered in a cookie): logged when the sign-up completes.
    const jar = await cookies();
    const ref = cleanRef(jar.get(REF_COOKIE)?.value);
    // An ambassador's code (their /a/ link, or typed on this page): credited when the card is saved (fulfilSetup).
    const ambCode = parseAmbassadorCode(jar.get(INVITE_COOKIE)?.value);
    const ambassador = ambCode ? await ambassadorForCode(ambCode) : null;
    const amb = ambassador && ambassador.userId !== user.id ? ambCode : null;
    const metadata = {
      purpose: "pro_signup",
      user_id: user.id,
      plan: input.plan,
      ...(examSessionId ? { exam_session_id: examSessionId } : {}),
      ...(ref ? { ref } : {}),
      ...(amb ? { amb } : {}),
    };
    const intent = await stripe().setupIntents.create({
      customer,
      usage: "off_session",
      automatic_payment_methods: { enabled: true },
      metadata,
    });
    if (!intent.client_secret) throw new Error("no client secret");
    return { ok: true, clientSecret: intent.client_secret };
  } catch (e) {
    console.error("startSetupAction", e);
    return { ok: false, error: "Couldn't start just now. Try again in a moment." };
  }
}

/** After confirmSetup succeeds in the page (and on /pro after a redirect). */
export async function finishSetupAction(setupIntentId: string): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  if (!user || !/^seti_[A-Za-z0-9]+$/.test(setupIntentId)) return { ok: false };
  try {
    // No revalidatePath here: it would re-render /pro/join in this response,
    // which now redirects a joined student to /pro and beats the page's own
    // move to /pro/welcome. The page does a full load right after anyway.
    const r = await fulfilSetup(setupIntentId, user.id);
    return { ok: r.ok };
  } catch (e) {
    console.error("finishSetupAction", e);
    return { ok: false };
  }
}
