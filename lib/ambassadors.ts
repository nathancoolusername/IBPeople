import "server-only";

import { cache } from "react";
import { createAdminClient } from "@/app/lib/supabase/admin";

// DiplomaHub ambassadors (migration 20270110120000, decided 2026-12-12).
// An ambassador starts with a trial month of Pro; Admin confirms them for a
// year, or they stop being one when the month ends. They get a hideable badge
// and a code: /a/<code>, or typed into the sign-up form, /codes, the /review
// code box or the Pro join page. Whoever
// comes in through them gets one extra coursework review; the first
// ambassador keeps a student. Everything here uses the service-role client:
// the tables have no policies.

/**
 * 3–16 lower-case letters and digits, starting with a letter (the table checks
 * the same). /codes checks 4-character ones against ambassadors before
 * treating them as a Deadline room.
 */
export const AMB_CODE_RE = /^[a-z][a-z0-9]{2,15}$/;

/** Pro sign-ups an ambassador's students need for the extra reviews (dp_free_review_status). */
export const REVIEW_BONUS_AT = 5;
export const REVIEW_BONUS = 2;
/** Paying students for a reference letter from Nathan (sent by hand, marked in Admin). */
export const LETTER_AT = 10;

/** A new ambassador's trial month: Pro and a working code for this long, unless Admin confirms them. */
export const AMBASSADOR_TRIAL_DAYS = 30;
/** Pro for a confirmed ambassador, then Admin renews it. */
export const AMBASSADOR_PRO_DAYS = 365;

/** PostgREST filter: confirmed, or still in the trial month (same rule as dp_ambassador_current). */
export const currentFilter = () => `confirmed_at.not.is.null,trial_ends_at.gt."${new Date().toISOString()}"`;

export type AmbassadorVia = "link" | "code" | "pro";
export type ReferralResult = "ok" | "unknown" | "self" | "already" | "error";

export type Ambassador = {
  userId: string;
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
};

export type AmbassadorStats = {
  userId: string;
  /** Everyone they brought in (new accounts and existing students who joined Pro with their code). */
  brought: number;
  /** New accounts made through their link or code. */
  accounts: number;
  /** Ever signed up for Pro. */
  pro: number;
  /** Pro sign-up live now (card saved, waiting for approval, or charged). */
  proNow: number;
  /** Charged. */
  paying: number;
  /** Visited in the last 7 / 30 days. */
  active7d: number;
  active30d: number;
};

export type PublicAmbassador = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  school: string | null;
  country: string | null;
  startedAt: string;
};

const toAmbassador = (r: Record<string, unknown>): Ambassador => ({
  userId: r.user_id as string,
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
});

/** A code as typed or pasted: "SARAH", " sarah ", or a whole /a/ link. Null if it can't be one. */
export function parseAmbassadorCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let s = raw.trim().toLowerCase();
  const at = s.lastIndexOf("/a/");
  if (at >= 0) s = s.slice(at + 3);
  s = s.replace(/[^a-z0-9]/g, "");
  return AMB_CODE_RE.test(s) ? s : null;
}

/** This student's ambassador row while they're a current ambassador, else null (also before the migration). */
export async function getMyAmbassador(uid: string): Promise<Ambassador | null> {
  const { data, error } = await createAdminClient().from("ambassadors").select("*").eq("user_id", uid).is("ended_at", null).or(currentFilter()).maybeSingle();
  if (error || !data) return null;
  return toAmbassador(data);
}

/** The current ambassador with this code, with their display name, or null. */
export async function ambassadorForCode(code: string): Promise<{ userId: string; displayName: string } | null> {
  if (!AMB_CODE_RE.test(code)) return null;
  const admin = createAdminClient();
  const { data, error } = await admin.from("ambassadors").select("user_id").eq("code", code).is("ended_at", null).or(currentFilter()).maybeSingle();
  if (error || !data) return null;
  const { data: p } = await admin.from("public_profiles").select("display_name").eq("id", data.user_id).maybeSingle();
  return { userId: data.user_id as string, displayName: (p?.display_name as string | undefined) || "A DiplomaHub ambassador" };
}

/**
 * Records that `userId` came in through the ambassador with `code`. The first
 * ambassador keeps a student. Never throws: sign-up and checkout must never fail here.
 */
export async function recordAmbassadorReferral(userId: string, code: string, via: AmbassadorVia, newAccount: boolean): Promise<ReferralResult> {
  if (!AMB_CODE_RE.test(code)) return "unknown";
  try {
    const { data, error } = await createAdminClient().rpc("dp_record_ambassador_referral", {
      p_user: userId,
      p_code: code,
      p_via: via,
      p_new_account: newAccount,
    });
    if (error) {
      console.warn("ambassador referral not recorded", error.message);
      return "error";
    }
    return data as ReferralResult;
  } catch (e) {
    console.warn("ambassador referral not recorded", e);
    return "error";
  }
}

/** Whether someone already brought this student in. */
export async function hasAmbassador(uid: string): Promise<boolean> {
  const { data } = await createAdminClient().from("ambassador_referrals").select("user_id").eq("user_id", uid).maybeSingle();
  return !!data;
}

/** Counts for one ambassador, or for all of them (null). Empty before the migration. */
export async function getAmbassadorStats(uid: string | null): Promise<AmbassadorStats[]> {
  const { data, error } = await createAdminClient().rpc("dp_ambassador_stats", { p_ambassador: uid });
  if (error || !Array.isArray(data)) return [];
  return (data as Record<string, number | string>[]).map((r) => ({
    userId: r.user_id as string,
    brought: Number(r.brought),
    accounts: Number(r.accounts),
    pro: Number(r.pro),
    proNow: Number(r.pro_now),
    paying: Number(r.paying),
    active7d: Number(r.active_7d),
    active30d: Number(r.active_30d),
  }));
}

/** Current ambassadors who show their badge, oldest first. Empty before the migration. */
export const getPublicAmbassadors = cache(async (): Promise<PublicAmbassador[]> => {
  const { data, error } = await createAdminClient()
    .from("public_ambassadors")
    .select("user_id, display_name, avatar_url, school, country, started_at")
    .order("started_at", { ascending: true });
  if (error || !data) return [];
  return data.map((r) => ({
    userId: r.user_id as string,
    displayName: (r.display_name as string | null) || "Student",
    avatarUrl: (r.avatar_url as string | null) ?? null,
    school: (r.school as string | null) ?? null,
    country: (r.country as string | null) ?? null,
    startedAt: r.started_at as string,
  }));
});

/** Ids of ambassadors who show their badge, once per request (leaderboards, profiles). */
export const getAmbassadorIds = cache(async (): Promise<Set<string>> => new Set((await getPublicAmbassadors()).map((a) => a.userId)));

export type AmbassadorWeeks = {
  /** Monday (UTC) of each week, oldest first, YYYY-MM-DD. */
  weeks: string[];
  /** Everyone brought in by the end of each week (running total). */
  brought: number[];
  /** Pro sign-ups among them by the end of each week (running total). */
  pro: number[];
  /** Of everyone brought in, how many visited DiplomaHub that week. */
  active: number[];
};

const DAY = 86_400_000;
const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Week by week for the charts: the last `count` weeks, this one included.
 * One ambassador (their page, Admin), or null for all of them together (Admin).
 */
export async function getAmbassadorWeeks(uid: string | null, count = 12): Promise<AmbassadorWeeks> {
  const admin = createAdminClient();
  const today = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate());
  const thisMonday = today - ((new Date(today).getUTCDay() + 6) % 7) * DAY;
  const starts = Array.from({ length: count }, (_, i) => thisMonday - (count - 1 - i) * 7 * DAY);
  const weekOf = (ms: number) => Math.floor((ms - starts[0]) / (7 * DAY));

  let query = admin.from("ambassador_referrals").select("user_id, created_at, pro_at").limit(5000);
  if (uid) query = query.eq("ambassador_id", uid);
  const { data: refs } = await query;
  const rows = refs ?? [];
  const runningTotal = (times: number[]) => starts.map((s) => times.filter((t) => t < s + 7 * DAY).length);
  const brought = runningTotal(rows.map((r) => Date.parse(r.created_at as string)));
  const pro = runningTotal(rows.filter((r) => r.pro_at).map((r) => Date.parse(r.pro_at as string)));

  // Visits since the first week, in small batches (no big .in() lists).
  const activeSets = starts.map(() => new Set<string>());
  const ids = rows.map((r) => r.user_id as string);
  for (let i = 0; i < ids.length; i += 200) {
    const { data: days } = await admin
      .from("user_activity_days")
      .select("user_id, day")
      .in("user_id", ids.slice(i, i + 200))
      .gte("day", isoDay(starts[0]))
      .limit(20000);
    for (const d of days ?? []) {
      const w = weekOf(Date.parse(`${d.day as string}T00:00:00Z`));
      if (w >= 0 && w < count) activeSets[w].add(d.user_id as string);
    }
  }

  return { weeks: starts.map(isoDay), brought, pro, active: activeSets.map((s) => s.size) };
}

// ── Applications (migration 20270112120000) ─────────────────────────────

export type MyApplication = { status: "pending" | "accepted" | "declined"; createdAt: string } | null;

/** The student's latest application, for the form on /ambassadors. Null before the migration runs. */
export async function getMyAmbassadorApplication(uid: string): Promise<MyApplication> {
  const { data } = await createAdminClient()
    .from("ambassador_applications")
    .select("status, created_at")
    .eq("user_id", uid)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? { status: data.status as "pending" | "accepted" | "declined", createdAt: data.created_at as string } : null;
}
