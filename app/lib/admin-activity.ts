import "server-only";

import { createAdminClient } from "@/app/lib/supabase/admin";
import { getCurrentUserId } from "@/app/lib/get-current-user";
import { isAdmin } from "@/app/lib/admin";

// Admin → Activity: who uses DiplomaHub and what for, person by person.
// Read straight from the feature tables with the service role, after the
// admin check. Deadline guests and admin accounts are left out of the list.
// Library downloads have no dates, so they aren't here.

const DAY = 86_400_000;

export const FEATURES = [
  { key: "practice", label: "Practice" },
  { key: "hub", label: "Hub" },
  { key: "bro", label: "Bro" },
  { key: "reviews", label: "Reviews" },
  { key: "games", label: "Games" },
  { key: "squads", label: "Squads & Reset" },
] as const;
export type FeatureKey = (typeof FEATURES)[number]["key"];

export type ActivePerson = {
  id: string;
  name: string;
  email: string;
  isPro: boolean;
  isAmbassador: boolean;
  joinedAt: string;
  lastSeen: string | null;
  daysActive: number;
  /** Things done in the range, per feature. */
  counts: Record<FeatureKey, number>;
};

export type ActivityList = {
  days: number;
  today: number;
  active7d: number;
  active30d: number;
  people: ActivePerson[];
  missing: string[];
};

export type ActivityEvent = { at: string; feature: FeatureKey | "visit"; text: string };

export type PersonActivity = {
  person: ActivePerson;
  /** Last 30 days, oldest first: was the student on DiplomaHub that day? */
  calendar: { day: string; active: boolean }[];
  events: ActivityEvent[];
};

type Result<T> = { ok: true; data: T } | { ok: false; error: string };
type Row = Record<string, unknown>;

// Every table that says "this student did something", with what to call it.
type Source = {
  table: string;
  user: string;
  at: string;
  feature: FeatureKey;
  select?: string;
  text: (r: Row) => string;
};

const REVIEW_KIND: Record<string, string> = { ia: "IA", ee: "EE", tok_essay: "TOK essay", tok_exhibition: "TOK exhibition" };

const SOURCES: Source[] = [
  { table: "practice_sets", user: "owner_id", at: "created_at", feature: "practice", select: "title", text: (r) => `Built a practice set${r.title ? `: ${r.title}` : ""}` },
  { table: "attempts", user: "user_id", at: "finished_at", feature: "practice", text: () => "Finished a practice set" },
  { table: "hub_items", user: "owner_id", at: "created_at", feature: "hub", select: "title, type", text: (r) => `Added to the Hub${r.type ? ` (${r.type})` : ""}${r.title ? `: ${r.title}` : ""}` },
  { table: "student_results", user: "user_id", at: "created_at", feature: "hub", text: () => "Logged a result (Progress)" },
  { table: "bro_messages", user: "user_id", at: "created_at", feature: "bro", select: "role", text: () => "Asked Bro something" },
  { table: "review_drafts", user: "user_id", at: "created_at", feature: "reviews", text: () => "Uploaded coursework for review" },
  { table: "review_projects", user: "user_id", at: "created_at", feature: "reviews", select: "kind", text: (r) => `Started a ${REVIEW_KIND[r.kind as string] ?? "coursework"} review project` },
  { table: "forty_five_plays", user: "user_id", at: "finished_at", feature: "games", text: () => "Played Forty-Five" },
  { table: "flag_runs", user: "user_id", at: "finished_at", feature: "games", select: "mode", text: (r) => `Played Flags${r.mode === "daily" ? " (daily)" : ""}` },
  { table: "dl_round_answers", user: "user_id", at: "created_at", feature: "games", text: () => "Played Deadline" },
  { table: "squad_members", user: "user_id", at: "joined_at", feature: "squads", text: () => "Joined a squad" },
  { table: "weekly_resets", user: "user_id", at: "done_at", feature: "squads", text: () => "Did a Sunday Reset" },
];

async function requireAdmin() {
  return isAdmin(await getCurrentUserId());
}

/** Everyone active in the last `days` days, most active first. */
export async function getActivityList(days: number): Promise<Result<ActivityList>> {
  if (!(await requireAdmin())) return { ok: false, error: "Not authorized" };
  const sb = createAdminClient();
  const since = new Date(Date.now() - days * DAY).toISOString();
  const missing: string[] = [];

  async function all(table: string, select: string, col: string, from: string): Promise<Row[]> {
    const out: Row[] = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await sb.from(table).select(select).gte(col, from).range(i, i + 999);
      if (error) {
        missing.push(table);
        return out;
      }
      out.push(...((data ?? []) as unknown as Row[]));
      if (!data || data.length < 1000) return out;
    }
  }

  const longest = Math.max(days, 30);
  const visitsFrom = new Date(Date.now() - longest * DAY).toISOString().slice(0, 10);
  const [visits, ...perSource] = await Promise.all([
    all("user_activity_days", "user_id, day", "day", visitsFrom),
    ...SOURCES.map((s) => all(s.table, `${s.user}, ${s.at}${s.table === "bro_messages" ? ", role" : ""}`, s.at, since)),
  ]);

  const today = new Date().toISOString().slice(0, 10);
  const cut = (d: number) => new Date(Date.now() - d * DAY).toISOString().slice(0, 10);
  const lastSeen = new Map<string, string>();
  const dayCount = new Map<string, number>();
  const sets = { today: new Set<string>(), d7: new Set<string>(), d30: new Set<string>() };
  for (const v of visits) {
    const id = v.user_id as string;
    const day = v.day as string;
    if (isAdmin(id)) continue;
    if (!lastSeen.has(id) || (lastSeen.get(id) as string) < day) lastSeen.set(id, day);
    if (day >= cut(days)) dayCount.set(id, (dayCount.get(id) ?? 0) + 1);
    if (day === today) sets.today.add(id);
    if (day > cut(7)) sets.d7.add(id);
    if (day > cut(30)) sets.d30.add(id);
  }

  const counts = new Map<string, Record<FeatureKey, number>>();
  const blank = (): Record<FeatureKey, number> => ({ practice: 0, hub: 0, bro: 0, reviews: 0, games: 0, squads: 0 });
  const deadlineDays = new Set<string>(); // Deadline and Bro: user + day already counted
  SOURCES.forEach((s, i) => {
    for (const r of perSource[i]) {
      if (s.table === "bro_messages" && r.role !== "user") continue;
      const id = r[s.user] as string | null;
      if (!id || isAdmin(id)) continue;
      // Deadline saves every answer and Bro every message: count a day of each once,
      // the same as the timeline's lines.
      if (s.table === "dl_round_answers" || s.table === "bro_messages") {
        const key = `${s.table}:${id}:${String(r[s.at]).slice(0, 10)}`;
        if (deadlineDays.has(key)) continue;
        deadlineDays.add(key);
      }
      const c = counts.get(id) ?? blank();
      c[s.feature]++;
      counts.set(id, c);
    }
  });

  const ids = [...new Set([...dayCount.keys(), ...counts.keys()])];
  const people: ActivePerson[] = [];
  const ambassadors = new Set<string>();
  const { data: amb } = await sb.from("ambassadors").select("user_id").is("ended_at", null);
  for (const a of amb ?? []) ambassadors.add(a.user_id as string);
  for (let i = 0; i < ids.length; i += 200) {
    const { data: users } = await sb
      .from("users")
      .select("id, display_name, email, is_pro, is_guest, created_at")
      .in("id", ids.slice(i, i + 200));
    for (const u of users ?? []) {
      if (u.is_guest) continue;
      const id = u.id as string;
      people.push({
        id,
        name: (u.display_name as string) || "No name",
        email: (u.email as string) ?? "",
        isPro: !!u.is_pro,
        isAmbassador: ambassadors.has(id),
        joinedAt: u.created_at as string,
        lastSeen: lastSeen.get(id) ?? null,
        daysActive: dayCount.get(id) ?? 0,
        counts: counts.get(id) ?? blank(),
      });
    }
  }
  const total = (p: ActivePerson) => Object.values(p.counts).reduce((n, c) => n + c, 0);
  people.sort((a, b) => b.daysActive - a.daysActive || total(b) - total(a) || (b.lastSeen ?? "").localeCompare(a.lastSeen ?? ""));

  return { ok: true, data: { days, today: sets.today.size, active7d: sets.d7.size, active30d: sets.d30.size, people, missing } };
}

/** One student: their last 30 days and everything they did in the range, newest first. */
export async function getPersonActivity(userId: string, days: number): Promise<Result<PersonActivity | null>> {
  if (!(await requireAdmin())) return { ok: false, error: "Not authorized" };
  const sb = createAdminClient();
  const span = Math.max(days, 30);
  const since = new Date(Date.now() - span * DAY).toISOString();

  const { data: u } = await sb.from("users").select("id, display_name, email, is_pro, created_at").eq("id", userId).maybeSingle();
  if (!u) return { ok: true, data: null };

  const [visitsRes, ambRes, ...rows] = await Promise.all([
    sb.from("user_activity_days").select("day").eq("user_id", userId).gte("day", since.slice(0, 10)).limit(400),
    sb.from("ambassadors").select("user_id").eq("user_id", userId).is("ended_at", null).maybeSingle(),
    ...SOURCES.map((s) =>
      sb
        .from(s.table)
        .select(`${s.at}${s.select ? `, ${s.select}` : ""}`)
        .eq(s.user, userId)
        .gte(s.at, since)
        .order(s.at, { ascending: false })
        .limit(150),
    ),
  ]);

  const visitDays = new Set(((visitsRes.data ?? []) as { day: string }[]).map((v) => v.day));
  const events: ActivityEvent[] = [];
  const counts: Record<FeatureKey, number> = { practice: 0, hub: 0, bro: 0, reviews: 0, games: 0, squads: 0 };
  const cutoff = new Date(Date.now() - days * DAY).toISOString();
  SOURCES.forEach((s, i) => {
    for (const r of ((rows[i].data ?? []) as unknown as Row[])) {
      if (s.table === "bro_messages" && r.role !== "user") continue;
      const at = r[s.at] as string | null;
      if (!at) continue;
      events.push({ at, feature: s.feature, text: s.text(r), table: s.table } as ActivityEvent);
    }
  });
  // Days on DiplomaHub with nothing recorded (reading, browsing the library…).
  const doneDays = new Set(events.map((e) => e.at.slice(0, 10)));
  for (const d of visitDays) if (!doneDays.has(d)) events.push({ at: `${d}T00:00:00Z`, feature: "visit", text: "Visited (nothing saved)" });
  events.sort((a, b) => b.at.localeCompare(a.at));

  // Bro chats and Deadline games come as many rows: one line per day each.
  const GROUPED: Record<string, (n: number) => string> = {
    bro_messages: (n) => (n === 1 ? "Asked Bro something" : `Asked Bro ${n} things`),
    dl_round_answers: (n) => `Played Deadline (${n} answer${n === 1 ? "" : "s"})`,
  };
  const groups = new Map<string, ActivityEvent & { n: number }>();
  const merged: ActivityEvent[] = [];
  for (const e of events as (ActivityEvent & { table?: string })[]) {
    const label = e.table ? GROUPED[e.table] : undefined;
    if (!label) {
      merged.push(e);
      continue;
    }
    const key = `${e.table}:${e.at.slice(0, 10)}`;
    const prev = groups.get(key);
    if (prev) {
      prev.n++;
      prev.text = label(prev.n);
    } else {
      const item = { ...e, n: 1, text: label(1) };
      groups.set(key, item);
      merged.push(item);
    }
  }
  const inRange = merged.filter((e) => e.at >= cutoff);
  for (const e of inRange) if (e.feature !== "visit") counts[e.feature as FeatureKey]++;

  const calendar = Array.from({ length: 30 }, (_, i) => {
    const day = new Date(Date.now() - (29 - i) * DAY).toISOString().slice(0, 10);
    return { day, active: visitDays.has(day) };
  });
  const sorted = [...visitDays].sort();
  const cutDay = cutoff.slice(0, 10);

  return {
    ok: true,
    data: {
      person: {
        id: u.id as string,
        name: (u.display_name as string) || "No name",
        email: (u.email as string) ?? "",
        isPro: !!u.is_pro,
        isAmbassador: !!ambRes.data,
        joinedAt: u.created_at as string,
        lastSeen: sorted.at(-1) ?? null,
        daysActive: sorted.filter((d) => d >= cutDay).length,
        counts,
      },
      calendar,
      events: inRange.slice(0, 200).map(({ at, feature, text }) => ({ at, feature, text })),
    },
  };
}
