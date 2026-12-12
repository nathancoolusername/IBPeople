"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "../supabase/server";
import { createAdminClient } from "../supabase/admin";
import { isAdmin } from "../admin";
import { createNotification } from "./notifications";
import type { ActionResult } from "../types";
import { AMBASSADOR_PRO_DAYS, AMBASSADOR_TRIAL_DAYS, AMB_CODE_RE, getAmbassadorStats, type AmbassadorStats } from "@/lib/ambassadors";

// Admin → Ambassadors (migrations 20270110120000 + 20270111120000).
// Service-role client after the admin check. Adding an ambassador starts
// their trial month (a month of Pro, entitlement source 'ambassador');
// Confirm gives them a year of Pro. Unconfirmed, they stop being an
// ambassador when the month ends. Ending one ends their ambassador Pro now.

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!isAdmin(user?.id)) return null;
  return { admin: createAdminClient(), user: user! };
}

export type AdminAmbassadorRow = {
  userId: string;
  displayName: string;
  email: string;
  code: string;
  school: string | null;
  country: string | null;
  showBadge: boolean;
  note: string | null;
  letterSentAt: string | null;
  startedAt: string;
  endedAt: string | null;
  trialEndsAt: string;
  /** Null while on the trial month. */
  confirmedAt: string | null;
  /** Trial month over without being confirmed: no longer an ambassador. */
  lapsed: boolean;
  /** Days left of the trial month (0 once it's over). */
  trialDaysLeft: number;
  proUntil: string | null;
  stats: AmbassadorStats | null;
};

export type AdminBroughtRow = { userId: string; displayName: string; via: string; newAccount: boolean; joinedAt: string; proAt: string | null; lastActive: string | null };

const DAY_MS = 86_400_000;
const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) || null : null);

export async function getAmbassadorsAdmin(): Promise<ActionResult<AdminAmbassadorRow[]>> {
  const ctx = await requireAdmin();
  if (!ctx) return { success: false, error: "Not authorized" };
  const { data, error } = await ctx.admin.from("ambassadors").select("*").order("started_at", { ascending: true });
  if (error) return { success: false, error: error.message };
  const ids = (data ?? []).map((r) => r.user_id as string);
  const [users, stats] = await Promise.all([
    ids.length ? ctx.admin.from("users").select("id, display_name, email, pro_expires_at").in("id", ids) : Promise.resolve({ data: [] as Record<string, unknown>[] }),
    getAmbassadorStats(null),
  ]);
  const byId = new Map((users.data ?? []).map((u) => [u.id as string, u]));
  const statsById = new Map(stats.map((s) => [s.userId, s]));
  return {
    success: true,
    data: (data ?? []).map((r) => {
      const u = byId.get(r.user_id as string);
      return {
        userId: r.user_id as string,
        displayName: (u?.display_name as string | undefined) || "Student",
        email: (u?.email as string | undefined) ?? "",
        code: r.code as string,
        school: (r.school as string | null) ?? null,
        country: (r.country as string | null) ?? null,
        showBadge: !!r.show_badge,
        note: (r.note as string | null) ?? null,
        letterSentAt: (r.letter_sent_at as string | null) ?? null,
        startedAt: r.started_at as string,
        endedAt: (r.ended_at as string | null) ?? null,
        trialEndsAt: r.trial_ends_at as string,
        confirmedAt: (r.confirmed_at as string | null) ?? null,
        lapsed: !r.confirmed_at && Date.parse(r.trial_ends_at as string) <= Date.now(),
        trialDaysLeft: Math.max(0, Math.ceil((Date.parse(r.trial_ends_at as string) - Date.now()) / DAY_MS)),
        proUntil: (u?.pro_expires_at as string | null | undefined) ?? null,
        stats: statsById.get(r.user_id as string) ?? null,
      };
    }),
  };
}

/** Everyone one ambassador brought in, newest first (admin only). */
export async function getAmbassadorBrought(ambassadorId: string): Promise<ActionResult<AdminBroughtRow[]>> {
  const ctx = await requireAdmin();
  if (!ctx) return { success: false, error: "Not authorized" };
  const { data, error } = await ctx.admin
    .from("ambassador_referrals")
    .select("user_id, via, new_account, created_at, pro_at")
    .eq("ambassador_id", ambassadorId)
    .order("created_at", { ascending: false })
    .limit(500);
  if (error) return { success: false, error: error.message };
  const ids = (data ?? []).map((r) => r.user_id as string);
  if (ids.length === 0) return { success: true, data: [] };
  const [users, days] = await Promise.all([
    ctx.admin.from("users").select("id, display_name").in("id", ids),
    ctx.admin.from("user_activity_days").select("user_id, day").in("user_id", ids).gte("day", new Date(Date.now() - 90 * DAY_MS).toISOString().slice(0, 10)),
  ]);
  const names = new Map((users.data ?? []).map((u) => [u.id as string, (u.display_name as string | null) || "Student"]));
  const last = new Map<string, string>();
  for (const d of days.data ?? []) {
    const prev = last.get(d.user_id as string);
    if (!prev || (d.day as string) > prev) last.set(d.user_id as string, d.day as string);
  }
  return {
    success: true,
    data: (data ?? []).map((r) => ({
      userId: r.user_id as string,
      displayName: names.get(r.user_id as string) ?? "Student",
      via: r.via as string,
      newAccount: !!r.new_account,
      joinedAt: r.created_at as string,
      proAt: (r.pro_at as string | null) ?? null,
      lastActive: last.get(r.user_id as string) ?? null,
    })),
  };
}

/** Makes a student an ambassador (or brings one back) on a trial month, with a month of Pro. */
export async function addAmbassador(input: { userId: string; code: string; school?: string; country?: string; note?: string }): Promise<ActionResult<null>> {
  const ctx = await requireAdmin();
  if (!ctx) return { success: false, error: "Not authorized" };
  const code = input.code.trim().toLowerCase();
  if (!AMB_CODE_RE.test(code)) return { success: false, error: "The code must be 3–16 letters and digits, starting with a letter (e.g. sarah or sarahparis)." };

  // /codes checks ambassador codes first, so a set or Hub code with the same letters would stop working.
  const { data: shared } = await ctx.admin.from("share_codes").select("code").eq("code", code.toUpperCase()).maybeSingle();
  if (shared) return { success: false, error: "That's already a shared set or Hub code. Pick another." };

  // A friend's invite code is 8 letters/digits too: the two must never clash.
  const { data: clash } = await ctx.admin.from("invite_links").select("user_id").eq("code", code).maybeSingle();
  if (clash) return { success: false, error: "That code is already a student's invite code. Pick another." };
  const { data: taken } = await ctx.admin.from("ambassadors").select("user_id").eq("code", code).neq("user_id", input.userId).maybeSingle();
  if (taken) return { success: false, error: "Another ambassador has that code." };

  const { error } = await ctx.admin.from("ambassadors").upsert(
    {
      user_id: input.userId,
      code,
      school: clean(input.school, 80),
      country: clean(input.country, 60),
      note: clean(input.note, 300),
      started_at: new Date().toISOString(),
      ended_at: null,
      trial_ends_at: new Date(Date.now() + AMBASSADOR_TRIAL_DAYS * DAY_MS).toISOString(),
      confirmed_at: null,
    },
    { onConflict: "user_id" },
  );
  if (error) return { success: false, error: error.message };

  // The trial month of Pro (full limits: plan 'monthly', not 'trial'). The admin account already has unlimited.
  if (!isAdmin(input.userId)) {
    const now = Date.now();
    const { error: e2 } = await ctx.admin.from("entitlements").insert({
      user_id: input.userId,
      plan: "monthly",
      source: "ambassador",
      starts_at: new Date(now).toISOString(),
      expires_at: new Date(now + AMBASSADOR_TRIAL_DAYS * DAY_MS).toISOString(),
      granted_by: ctx.user.id,
      note: "Ambassador trial month",
    });
    if (e2) return { success: false, error: `Ambassador added, but Pro wasn't: ${e2.message}` };
  }

  // Their application, if they sent one, is answered.
  await ctx.admin
    .from("ambassador_applications")
    .update({ status: "accepted", reviewed_at: new Date().toISOString() })
    .eq("user_id", input.userId)
    .eq("status", "pending");

  await createNotification({
    userId: input.userId,
    actorId: ctx.user.id,
    type: "admin_pro_upgrade",
    message: "You're a DiplomaHub ambassador for a trial month, with DiplomaPro on us. Your link, code and numbers are on your ambassador page.",
    link: "/ambassador",
  });

  revalidatePath("/admin/ambassadors");
  revalidatePath("/ambassadors");
  return { success: true, data: null };
}

export async function updateAmbassador(userId: string, input: { school?: string; country?: string; note?: string }): Promise<ActionResult<null>> {
  const ctx = await requireAdmin();
  if (!ctx) return { success: false, error: "Not authorized" };
  const { error } = await ctx.admin
    .from("ambassadors")
    .update({ school: clean(input.school, 80), country: clean(input.country, 60), note: clean(input.note, 300) })
    .eq("user_id", userId);
  if (error) return { success: false, error: error.message };
  revalidatePath("/admin/ambassadors");
  revalidatePath("/ambassadors");
  return { success: true, data: null };
}

/** Stops an ambassador: badge and code off now, their ambassador Pro ends now. Students they brought in stay counted. */
export async function endAmbassador(userId: string): Promise<ActionResult<null>> {
  const ctx = await requireAdmin();
  if (!ctx) return { success: false, error: "Not authorized" };
  const nowIso = new Date().toISOString();
  const { error } = await ctx.admin.from("ambassadors").update({ ended_at: nowIso }).eq("user_id", userId);
  if (error) return { success: false, error: error.message };
  // Running ones end now; any that hadn't started yet end at their start (expires_at >= starts_at).
  const { data: ents } = await ctx.admin.from("entitlements").select("id, starts_at").eq("user_id", userId).eq("source", "ambassador").gt("expires_at", nowIso);
  for (const e of ents ?? []) {
    const end = (e.starts_at as string) > nowIso ? (e.starts_at as string) : nowIso;
    await ctx.admin.from("entitlements").update({ expires_at: end }).eq("id", e.id);
  }
  await ctx.admin.rpc("dp_refresh_pro");
  revalidatePath("/admin/ambassadors");
  revalidatePath("/ambassadors");
  return { success: true, data: null };
}

/** The trial month worked out: confirmed, with a year of Pro from when the trial month's Pro ends. */
export async function confirmAmbassador(userId: string): Promise<ActionResult<null>> {
  const ctx = await requireAdmin();
  if (!ctx) return { success: false, error: "Not authorized" };
  const { data: row, error } = await ctx.admin.from("ambassadors").update({ confirmed_at: new Date().toISOString() }).eq("user_id", userId).is("ended_at", null).is("confirmed_at", null).select("user_id").maybeSingle();
  if (error) return { success: false, error: error.message };
  if (!row) return { success: false, error: "Already confirmed, or ended." };
  const pro = await renewAmbassadorPro(userId);
  if (!pro.success) return { success: false, error: `Confirmed, but Pro wasn't given: ${pro.error}` };
  await createNotification({
    userId,
    actorId: ctx.user.id,
    type: "admin_pro_upgrade",
    message: "Your trial month went great: you're a DiplomaHub ambassador for the year, with a year of DiplomaPro on us.",
    link: "/ambassador",
  });
  revalidatePath("/ambassadors");
  return { success: true, data: null };
}

/** Another year of ambassador Pro, from when the current one ends. */
export async function renewAmbassadorPro(userId: string): Promise<ActionResult<null>> {
  const ctx = await requireAdmin();
  if (!ctx) return { success: false, error: "Not authorized" };
  const { data: last } = await ctx.admin
    .from("entitlements")
    .select("expires_at")
    .eq("user_id", userId)
    .eq("source", "ambassador")
    .order("expires_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const from = Math.max(Date.now(), last ? Date.parse(last.expires_at as string) : 0);
  const { error } = await ctx.admin.from("entitlements").insert({
    user_id: userId,
    plan: "one_year",
    source: "ambassador",
    starts_at: new Date(from).toISOString(),
    expires_at: new Date(from + AMBASSADOR_PRO_DAYS * DAY_MS).toISOString(),
    granted_by: ctx.user.id,
    note: "Ambassador (renewed)",
  });
  if (error) return { success: false, error: error.message };
  revalidatePath("/admin/ambassadors");
  return { success: true, data: null };
}

export async function markLetterSent(userId: string, sent: boolean): Promise<ActionResult<null>> {
  const ctx = await requireAdmin();
  if (!ctx) return { success: false, error: "Not authorized" };
  const { error } = await ctx.admin.from("ambassadors").update({ letter_sent_at: sent ? new Date().toISOString() : null }).eq("user_id", userId);
  if (error) return { success: false, error: error.message };
  revalidatePath("/admin/ambassadors");
  return { success: true, data: null };
}

// ── Applications (migration 20270112120000) ───────────────────────────────

export type AmbassadorApplicationRow = {
  id: string;
  userId: string;
  displayName: string;
  email: string;
  school: string;
  country: string;
  year: string;
  why: string;
  instagram: string | null;
  createdAt: string;
};

/** Open applications, oldest first. Empty before the migration runs. */
export async function getAmbassadorApplications(): Promise<ActionResult<AmbassadorApplicationRow[]>> {
  const ctx = await requireAdmin();
  if (!ctx) return { success: false, error: "Not authorized" };
  const { data, error } = await ctx.admin
    .from("ambassador_applications")
    .select("id, user_id, school, country, year, why, instagram, created_at")
    .eq("status", "pending")
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) return { success: true, data: [] };
  const ids = [...new Set((data ?? []).map((r) => r.user_id as string))];
  const { data: users } = ids.length ? await ctx.admin.from("users").select("id, display_name, email").in("id", ids) : { data: [] };
  const byId = new Map((users ?? []).map((u) => [u.id as string, u]));
  return {
    success: true,
    data: (data ?? []).map((r) => {
      const u = byId.get(r.user_id as string);
      return {
        id: r.id as string,
        userId: r.user_id as string,
        displayName: (u?.display_name as string) ?? "Student",
        email: (u?.email as string) ?? "",
        school: r.school as string,
        country: r.country as string,
        year: r.year as string,
        why: r.why as string,
        instagram: (r.instagram as string) ?? null,
        createdAt: r.created_at as string,
      };
    }),
  };
}

export async function declineApplication(id: string): Promise<ActionResult<null>> {
  const ctx = await requireAdmin();
  if (!ctx) return { success: false, error: "Not authorized" };
  const { data, error } = await ctx.admin
    .from("ambassador_applications")
    .update({ status: "declined", reviewed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "pending")
    .select("user_id")
    .maybeSingle();
  if (error) return { success: false, error: error.message };
  if (data) {
    await createNotification({
      userId: data.user_id as string,
      actorId: ctx.user.id,
      type: "admin_pro_upgrade",
      message: "Thanks for applying to be a DiplomaHub ambassador. We can't take you on right now, but we'd love you to keep using DiplomaHub and spread the word.",
      link: "/ambassadors",
    });
  }
  revalidatePath("/admin/ambassadors");
  return { success: true, data: null };
}
