"use server";

import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getCurrentUserId } from "@/app/lib/get-current-user";
import { checkRateLimit } from "@/app/lib/ratelimit";
import { resolveOrigin } from "@/app/lib/resolveOrigin";
import { createAdminClient } from "@/app/lib/supabase/admin";
import type { ActionResult } from "@/app/lib/types";
import { INVITE_COOKIE, INVITE_COOKIE_MAX_AGE } from "@/lib/review/free";
import { BLOCKED_TEXT_MESSAGE, isBlockedText } from "@/lib/moderation";
import { AMBASSADOR_YEARS } from "@/lib/ambassador-apply";
import { ambassadorForCode, getMyAmbassador, hasAmbassador, parseAmbassadorCode, recordAmbassadorReferral } from "@/lib/ambassadors";

/**
 * /pro/join: a student types an ambassador's code before saving their card.
 * It goes into the same cookie as the /a/ link; checkout copies it into the
 * sign-up and the ambassador is credited when the card is saved.
 */
export async function applyAmbassadorCode(formData: FormData): Promise<ActionResult<{ name: string }>> {
  const uid = await getCurrentUserId();
  if (!uid) return { success: false, error: "Log in first." };
  const limit = await checkRateLimit("write", `amb-code:${uid}`);
  if (!limit.allowed) return { success: false, error: limit.error };

  const code = parseAmbassadorCode(formData.get("code"));
  const amb = code ? await ambassadorForCode(code) : null;
  if (!code || !amb) return { success: false, error: "That code doesn't exist. Check it with your ambassador." };
  if (amb.userId === uid) return { success: false, error: "That's your own code. Share it with others." };
  if (await hasAmbassador(uid)) return { success: false, error: "An ambassador has already been thanked for your account." };

  // Already signed up for Pro (card saved before typing the code): there's
  // no checkout left to carry it, so credit the ambassador now.
  const { data: signedUp } = await createAdminClient()
    .from("pro_signups")
    .select("user_id")
    .eq("user_id", uid)
    .in("status", ["card_saved", "action_needed", "charged"])
    .limit(1)
    .maybeSingle();
  if (signedUp) {
    const res = await recordAmbassadorReferral(uid, code, "pro", false);
    if (res === "ok") {
      revalidatePath("/pro/join");
      return { success: true, data: { name: amb.displayName } };
    }
    if (res === "already") return { success: false, error: "An ambassador has already been thanked for your account." };
    return { success: false, error: "That code doesn't exist. Check it with your ambassador." };
  }

  const origin = resolveOrigin(await headers());
  (await cookies()).set(INVITE_COOKIE, code, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https://"),
    maxAge: INVITE_COOKIE_MAX_AGE,
    path: "/",
  });
  return { success: true, data: { name: amb.displayName } };
}

/** An ambassador shows or hides their badge (and their place on /ambassadors). */
export async function setAmbassadorBadgeShown(show: boolean): Promise<ActionResult<null>> {
  const uid = await getCurrentUserId();
  if (!uid) return { success: false, error: "Log in first." };
  if (!(await getMyAmbassador(uid))) return { success: false, error: "You're not an ambassador." };
  const { error } = await createAdminClient().from("ambassadors").update({ show_badge: !!show }).eq("user_id", uid);
  if (error) return { success: false, error: "Couldn't save. Try again." };
  revalidatePath("/ambassador");
  revalidatePath("/ambassadors");
  revalidatePath(`/profile/${uid}`);
  return { success: true, data: null };
}

// ── Applications (/ambassadors form, migration 20270112120000) ─────────────

const text = (v: FormDataEntryValue | null, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

export async function applyToBeAmbassador(_: unknown, formData: FormData): Promise<ActionResult<null>> {
  const uid = await getCurrentUserId();
  if (!uid) return { success: false, error: "Log in first, so we know which account to make an ambassador." };
  const limit = await checkRateLimit("write", `amb-apply:${uid}`);
  if (!limit.allowed) return { success: false, error: limit.error };

  const school = text(formData.get("school"), 120);
  const country = text(formData.get("country"), 60);
  const year = text(formData.get("year"), 10);
  const why = typeof formData.get("why") === "string" ? (formData.get("why") as string).trim().slice(0, 1500) : "";
  const instagram = text(formData.get("instagram"), 31).replace(/^@/, "").toLowerCase() || null;

  if (school.length < 2) return { success: false, error: "Add your school." };
  if (country.length < 2) return { success: false, error: "Add your country." };
  if (!AMBASSADOR_YEARS.some((y) => y.value === year)) return { success: false, error: "Pick your year." };
  if (why.length < 20) return { success: false, error: "Tell us a bit more about why (a sentence or two)." };
  if (instagram && !/^[a-z0-9._]{1,30}$/.test(instagram)) return { success: false, error: "That Instagram handle doesn't look right. Leave it empty if you like." };
  if ([school, country, why, instagram ?? ""].some((t) => isBlockedText(t, "content"))) return { success: false, error: BLOCKED_TEXT_MESSAGE };

  if (await getMyAmbassador(uid)) return { success: false, error: "You're already an ambassador." };
  const { error } = await createAdminClient().from("ambassador_applications").insert({ user_id: uid, school, country, year, why, instagram });
  if (error) {
    if (error.code === "23505") return { success: false, error: "We already have your application. We'll be in touch." };
    console.error("[ambassador apply]", error.message);
    return { success: false, error: "Couldn't send it. Try again, or DM us on Instagram." };
  }
  revalidatePath("/admin/ambassadors");
  return { success: true, data: null };
}
