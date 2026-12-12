// app/actions.ts
"use server";

import { createClient } from "../lib/supabase/server";
import { createAdminClient } from "../lib/supabase/admin";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { resolveOrigin } from "../lib/resolveOrigin";
import { requireField, requireOneOf } from "../lib/validation";
import { checkRateLimit, getClientIp } from "../lib/ratelimit";
import { isSafeNext } from "../lib/isSafeNext";
import type { ActionResult } from "../lib/types";
import { cancelSignup } from "@/lib/stripe/signup";
import { nameProblem } from "@/lib/names";
import { INVITE_COOKIE, INVITE_COOKIE_MAX_AGE, codeExists, parseInviteCode, recordInviteFromCookie } from "@/lib/review/free";

const IB_YEAR_OPTIONS = ["MYP", "Pre-IB", "DP1", "DP2", "Alumni", "Educator"];

export async function signUp(
  formData: FormData,
): Promise<ActionResult<null> | void> {
  const rateLimit = await checkRateLimit("auth", await getClientIp());
  if (!rateLimit.allowed) return { success: false, error: rateLimit.error };

  const supabase = await createClient();

  const displayName = requireField(
    formData.get("display_name"),
    "Display name",
    100,
  );
  if ("error" in displayName) return { success: false, error: displayName.error };
  const nameIssue = nameProblem(displayName.value);
  if (nameIssue) return { success: false, error: nameIssue };

  const ibYear = requireOneOf(
    formData.get("ib_year"),
    "IB year",
    IB_YEAR_OPTIONS,
  );
  if ("error" in ibYear) return { success: false, error: ibYear.error };

  // A friend's invite code typed (or filled in from their link). Optional, but
  // if it's there it has to be a real one, before any account is made.
  const rawInvite = String(formData.get("invite_code") ?? "").trim();
  const inviteCode = parseInviteCode(rawInvite);
  if (rawInvite && (!inviteCode || !(await codeExists(inviteCode)))) {
    return { success: false, error: "That code doesn't exist. Check it with whoever gave it to you, or leave it empty." };
  }

  const email = formData.get("email") as string;
  const password = formData.get("password") as string;

  // A Deadline guest (anonymous sign-in) signing up: turn the guest into this
  // account instead of making a new one. Same user id, so their games and
  // wins stay theirs. (Their email reaches public.users through the
  // on_auth_user_email_changed trigger, migration 20261208120000.)
  const {
    data: { user: current },
  } = await supabase.auth.getUser();
  if (current?.is_anonymous) {
    const { error: upgradeError } = await supabase.auth.updateUser({
      email,
      password,
      data: { display_name: displayName.value, ib_year: ibYear.value },
    });
    if (upgradeError) {
      return {
        success: false,
        error: /already|registered|exists/i.test(upgradeError.message)
          ? "That email already has an account. Log in instead (your guest games stay with the guest)."
          : upgradeError.message,
      };
    }
    await supabase.from("users").update({ display_name: displayName.value, ib_year: ibYear.value }).eq("id", current.id);
    await recordInviteFromCookie(current.id, inviteCode); // a friend's invite link or code: they get a free review
    // A fresh token, so the site sees a full account (not a guest) straight away.
    await supabase.auth.refreshSession();
    redirect(isSafeNext(formData.get("next") as string | null) ?? "/profile/edit");
  }

  const { data: created, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: displayName.value, ib_year: ibYear.value } },
  });

  if (error) return { success: false, error: error.message };
  if (created.user) await recordInviteFromCookie(created.user.id, inviteCode); // a friend's invite link or code: they get a free review
  // A shared code link sends people here with ?next=/codes?c=… so the code is waiting for them.
  redirect(isSafeNext(formData.get("next") as string | null) ?? "/profile/edit");
}

// Returns where to go instead of redirecting: the browser then does a full
// page load there. A server-action redirect renders the target inside this
// same request, which went through proxy.ts before the session cookie
// existed, so "/" came back as the cached signed-out homepage (and stayed in
// the client router cache) until a refresh.
export async function signIn(
  formData: FormData,
): Promise<ActionResult<{ next: string }>> {
  const rateLimit = await checkRateLimit("auth", await getClientIp());
  if (!rateLimit.allowed) return { success: false, error: rateLimit.error };

  const supabase = await createClient();

  const { error } = await supabase.auth.signInWithPassword({
    email: formData.get("email") as string,
    password: formData.get("password") as string,
  });

  if (error) return { success: false, error: error.message };
  const safeNext = isSafeNext(formData.get("next") as string | null);
  return { success: true, data: { next: safeNext ?? "/" } };
}

export async function signInWithGoogle(formData: FormData) {
  const supabase = await createClient();
  const origin = resolveOrigin(await headers());
  const safeNext = isSafeNext(formData.get("next") as string | null);
  const redirectTo = safeNext
    ? `${origin}/auth/callback?next=${encodeURIComponent(safeNext)}`
    : `${origin}/auth/callback`;

  // A friend's invite code from the sign-up page: the callback credits it if
  // Google makes a new account (same cookie as the /invite/<code> link).
  // A mistyped code goes back to sign-up with the same message the email
  // form gives, rather than vanishing on the way to Google.
  const rawInvite = String(formData.get("invite_code") ?? "").trim();
  const inviteCode = parseInviteCode(rawInvite);
  if (rawInvite && (!inviteCode || !(await codeExists(inviteCode)))) {
    const back = new URLSearchParams({ i: rawInvite.slice(0, 40), code_error: "1" });
    if (safeNext) back.set("next", safeNext);
    redirect(`/signup?${back}`);
  }
  if (inviteCode) {
    (await cookies()).set(INVITE_COOKIE, inviteCode, {
      httpOnly: true,
      sameSite: "lax",
      secure: origin.startsWith("https://"),
      maxAge: INVITE_COOKIE_MAX_AGE,
      path: "/",
    });
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
    },
  });

  if (error) redirect("/login?error=oauth_failed");
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function requestPasswordReset(
  email: string,
): Promise<ActionResult<null>> {
  const rateLimit = await checkRateLimit("auth", await getClientIp());
  if (!rateLimit.allowed) return { success: false, error: rateLimit.error };

  const supabase = await createClient();
  const origin = resolveOrigin(await headers());

  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/reset-password`,
  });

  // Always report success regardless of whether the email is registered —
  // revealing that here would let anyone enumerate real accounts by email.
  if (error) console.error("Password reset request failed:", error.message);
  return { success: true, data: null };
}

export async function updatePassword(
  password: string,
): Promise<ActionResult<null>> {
  if (password.length < 6) {
    return { success: false, error: "Password must be at least 6 characters" };
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      success: false,
      error: "Reset link expired or invalid — request a new one.",
    };
  }

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { success: false, error: error.message };
  return { success: true, data: null };
}

// app/actions.ts — add this
export async function resendConfirmation(
  email: string,
): Promise<ActionResult<null>> {
  const supabase = await createClient();

  const { error } = await supabase.auth.resend({
    type: "signup",
    email,
  });

  if (error) return { success: false, error: error.message };
  return { success: true, data: null };
}

// Deleting an auth user requires the service-role client — there's no
// client-facing "delete my own account" API on the regular session client.
// The actual cascade (removing all their resources/articles/discussions/
// comments/etc.) happens at the DB level via ON DELETE CASCADE foreign keys,
// not here — see PROJECT_CONTEXT.md's account-deletion section.
export async function deleteAccount(): Promise<ActionResult<null> | void> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "Not logged in" };

  // A DiplomaPro plan stops first: otherwise a monthly subscription would
  // keep charging after the account (and its sign-up row) is gone.
  try {
    await cancelSignup(user.id, "now", { includePaid: true });
  } catch (e) {
    console.error("deleteAccount: cancel plan", e);
    return { success: false, error: "Couldn't cancel your DiplomaPro plan. Try again, or contact us." };
  }

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return { success: false, error: error.message };

  await supabase.auth.signOut();
  redirect("/");
}

// app/actions.ts — add this
export async function updateProfile(
  formData: FormData,
): Promise<ActionResult<null>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { success: false, error: "Not logged in" };

  const displayName = requireField(
    formData.get("display_name"),
    "Display name",
    100,
  );
  if ("error" in displayName) return { success: false, error: displayName.error };
  // Only a new name is checked: an old email-style name (kehaoren2010) can
  // stay while the student edits something else. The database enforces the same.
  const { data: current } = await supabase.from("users").select("display_name").eq("id", user.id).maybeSingle();
  if (displayName.value !== current?.display_name) {
    const nameIssue = nameProblem(displayName.value);
    if (nameIssue) return { success: false, error: nameIssue };
  }

  const ibYear = requireOneOf(
    formData.get("ib_year"),
    "IB year",
    IB_YEAR_OPTIONS,
  );
  if ("error" in ibYear) return { success: false, error: ibYear.error };

  const { error } = await supabase
    .from("users")
    .update({
      display_name: displayName.value,
      ib_year: ibYear.value,
    })
    .eq("id", user.id);

  if (error) return { success: false, error: error.message };
  return { success: true, data: null };
}
