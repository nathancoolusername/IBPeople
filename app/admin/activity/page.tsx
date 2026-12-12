import Link from "next/link";
import { FEATURES, getActivityList, getPersonActivity, type ActivePerson, type FeatureKey } from "@/app/lib/admin-activity";
import { parseRange } from "@/app/lib/admin-stats";
import { Empty, PageHeader, Panel, RangeSelect, StatCard, StatGrid, StatsError } from "@/components/admin/ui";
import { AmbassadorTag } from "@/components/shared/AmbassadorTag";

type Props = { searchParams: Promise<{ range?: string; u?: string; f?: string; q?: string }> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SHOWN = 150;
const FILTERS = [
  { key: "all", label: "Everyone" },
  { key: "ambassadors", label: "Ambassadors" },
  { key: "pro", label: "Pro" },
  { key: "quiet", label: "Visited, did nothing" },
] as const;

const dateFmt = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/Dublin" });
const timeFmt = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Dublin" });
const total = (p: ActivePerson) => Object.values(p.counts).reduce((n, c) => n + c, 0);

// Admin → Activity: who's on DiplomaHub and what they use, person by person.
// ?u=<id> opens one student's last 30 days and timeline.
export default async function AdminActivityPage({ searchParams }: Props) {
  const sp = await searchParams;
  const range = parseRange(sp.range);
  const filter = FILTERS.some((f) => f.key === sp.f) ? (sp.f as (typeof FILTERS)[number]["key"]) : "all";
  const q = (sp.q ?? "").trim().toLowerCase().slice(0, 80);
  const selected = sp.u && UUID.test(sp.u) ? sp.u : null;

  const [list, person] = await Promise.all([getActivityList(range), selected ? getPersonActivity(selected, range) : Promise.resolve(null)]);
  const header = (
    <PageHeader
      title="Activity"
      description="Who's on DiplomaHub and what they use: practice, the Hub, Bro, coursework reviews, games, squads. A day counts as active when the student opened the site signed in. Click a name for their days and everything they did. Guests and your own account are left out; library downloads have no dates, so they don't show."
    />
  );
  if (!list.ok) {
    return (
      <>
        {header}
        <StatsError error={list.error} />
      </>
    );
  }

  const { people, today, active7d, active30d, missing } = list.data;
  const link = (extra: Record<string, string | null>) => {
    const p = new URLSearchParams();
    if (range !== 30) p.set("range", String(range));
    if (filter !== "all") p.set("f", filter);
    if (q) p.set("q", q);
    for (const [k, v] of Object.entries(extra)) if (v === null) p.delete(k);
    else p.set(k, v);
    const s = p.toString();
    return `/admin/activity${s ? `?${s}` : ""}`;
  };

  const filtered = people.filter((p) => {
    if (filter === "ambassadors" && !p.isAmbassador) return false;
    if (filter === "pro" && !p.isPro) return false;
    if (filter === "quiet" && (total(p) > 0 || p.daysActive === 0)) return false;
    if (q && !p.name.toLowerCase().includes(q) && !p.email.toLowerCase().includes(q)) return false;
    return true;
  });
  const usedBy = (k: FeatureKey) => people.filter((p) => p.counts[k] > 0).length;

  return (
    <>
      {header}

      <StatGrid>
        <StatCard accent label="Active today" value={today} />
        <StatCard label="Active this week" value={active7d} hint="opened the site in the last 7 days" />
        <StatCard label="Active this month" value={active30d} hint="in the last 30 days" />
        <StatCard label={`Did something (${range}d)`} value={people.filter((p) => total(p) > 0).length} hint={`of ${people.length} active in ${range} days`} />
      </StatGrid>

      {person && person.ok && person.data && (
        <Panel
          title={person.data.person.name}
          description={`${person.data.person.email} · joined ${dateFmt(person.data.person.joinedAt)}${person.data.person.lastSeen ? ` · last on ${dateFmt(person.data.person.lastSeen)}` : ""}`}
        >
          <div className="flex flex-wrap items-center gap-sm">
            {person.data.person.isAmbassador && <AmbassadorTag />}
            {person.data.person.isPro && <ProTag />}
            <Link href={link({ u: null })} className="ml-auto text-label-md font-semibold text-primary hover:underline">
              Close
            </Link>
          </div>

          <div className="flex flex-col gap-xs">
            <p className="text-label-md font-semibold text-on-surface">
              Last 30 days: on DiplomaHub {person.data.calendar.filter((d) => d.active).length} of 30 days
            </p>
            <div className="flex flex-wrap gap-1" role="img" aria-label={`Active on ${person.data.calendar.filter((d) => d.active).length} of the last 30 days`}>
              {person.data.calendar.map((d) => (
                <span
                  key={d.day}
                  title={`${dateFmt(d.day)}: ${d.active ? "on DiplomaHub" : "not on"}`}
                  className={`h-5 w-5 rounded ${d.active ? "bg-primary" : "bg-surface-container-high"}`}
                />
              ))}
            </div>
            <p className="text-label-sm text-on-surface-variant">
              {dateFmt(person.data.calendar[0].day)} → today
            </p>
          </div>

          <FeatureChips counts={person.data.person.counts} />

          {person.data.events.length === 0 ? (
            <Empty>Nothing in the last {range} days.</Empty>
          ) : (
            <ol className="flex flex-col divide-y divide-outline-variant rounded-xl border border-outline-variant">
              {person.data.events.map((e, i) => (
                <li key={`${e.at}-${i}`} className="flex items-start gap-md px-md py-xs min-w-0">
                  <span className="shrink-0 w-24 text-label-sm text-on-surface-variant tabular-nums">
                    {dateFmt(e.at)}
                    {e.feature !== "visit" && <span className="block">{timeFmt(e.at)}</span>}
                  </span>
                  <span className="shrink-0 w-24 text-label-sm font-semibold text-on-surface-variant">
                    {e.feature === "visit" ? "Visit" : FEATURES.find((f) => f.key === e.feature)?.label}
                  </span>
                  <span className={`min-w-0 break-words text-body-md ${e.feature === "visit" ? "text-on-surface-variant" : "text-on-surface"}`}>{e.text}</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      )}
      {person && person.ok && !person.data && <Empty>That account doesn&apos;t exist anymore.</Empty>}

      <Panel title="What people use" description={`How many of the ${people.length} students active in the last ${range} days used each part.`}>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-sm">
          {FEATURES.map((f) => (
            <div key={f.key} className="rounded-xl bg-surface-container-low px-md py-sm min-w-0">
              <p className="text-label-sm text-on-surface-variant">{f.label}</p>
              <p className="font-semibold tabular-nums text-on-surface">
                {usedBy(f.key)}
                <span className="ml-xs text-label-sm font-normal text-on-surface-variant">{people.length ? `${Math.round((usedBy(f.key) / people.length) * 100)}%` : ""}</span>
              </p>
            </div>
          ))}
        </div>
        {missing.length > 0 && <p className="text-label-sm text-on-surface-variant">Couldn&apos;t read: {missing.join(", ")}.</p>}
      </Panel>

      <Panel title="People" description="Most active first: days on DiplomaHub, then how much they did. The numbers are things done in the range (sets finished, Hub items added, questions to Bro…).">
        <div className="flex flex-wrap items-center gap-sm">
          <RangeSelect basePath="/admin/activity" range={range} />
          <nav aria-label="Filter" className="inline-flex flex-wrap rounded-full border border-outline-variant bg-surface-container-lowest p-0.5">
            {FILTERS.map((f) => (
              <Link
                key={f.key}
                href={link({ f: f.key === "all" ? null : f.key, u: null })}
                aria-current={f.key === filter ? "true" : undefined}
                className={`rounded-full px-md py-1 text-label-md font-semibold ${f.key === filter ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-primary"}`}
              >
                {f.label}
              </Link>
            ))}
          </nav>
          <form action="/admin/activity" method="get" className="flex gap-xs ml-auto min-w-0">
            {range !== 30 && <input type="hidden" name="range" value={range} />}
            {filter !== "all" && <input type="hidden" name="f" value={filter} />}
            <input
              name="q"
              defaultValue={q}
              placeholder="Name or email"
              aria-label="Search by name or email"
              className="min-w-0 w-48 rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-xs text-label-md"
            />
            <button type="submit" className="rounded-lg bg-primary px-md py-xs text-label-md font-semibold text-on-primary cursor-pointer">
              Search
            </button>
          </form>
        </div>

        {filtered.length === 0 ? (
          <Empty>Nobody matches.</Empty>
        ) : (
          <ul className="flex flex-col gap-sm">
            {filtered.slice(0, SHOWN).map((p) => (
              <li key={p.id} className={`rounded-xl border p-md flex flex-col gap-sm min-w-0 ${p.id === selected ? "border-primary bg-primary-fixed/30" : "border-outline-variant"}`}>
                <div className="flex flex-wrap items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <Link href={link({ u: p.id })} className="font-semibold text-on-surface hover:text-primary [overflow-wrap:anywhere]">
                      {p.name}
                    </Link>
                    {p.isAmbassador && <AmbassadorTag />}
                    {p.isPro && <ProTag />}
                    <p className="text-label-sm text-on-surface-variant break-all">{p.email}</p>
                  </div>
                  <p className="text-label-md text-right text-on-surface-variant">
                    <span className="font-semibold text-on-surface tabular-nums">{p.daysActive}</span> of {range} days
                    <br />
                    {p.lastSeen ? `last on ${dateFmt(p.lastSeen)}` : "no visit recorded"}
                  </p>
                </div>
                <FeatureChips counts={p.counts} />
              </li>
            ))}
          </ul>
        )}
        {filtered.length > SHOWN && (
          <p className="text-label-md text-on-surface-variant">
            Showing the {SHOWN} most active of {filtered.length}. Search to find someone else.
          </p>
        )}
      </Panel>
    </>
  );
}

function FeatureChips({ counts }: { counts: Record<FeatureKey, number> }) {
  const used = FEATURES.filter((f) => counts[f.key] > 0);
  if (used.length === 0) return <p className="text-label-md text-on-surface-variant">Visited, but didn&apos;t save anything (reading, browsing).</p>;
  return (
    <ul className="flex flex-wrap gap-xs" aria-label="What they used">
      {used.map((f) => (
        <li key={f.key} className="rounded-full bg-surface-container px-sm py-px text-label-sm text-on-surface">
          {f.label} <span className="font-semibold tabular-nums">{counts[f.key]}</span>
        </li>
      ))}
    </ul>
  );
}

function ProTag() {
  return <span className="ml-xs inline-flex items-center rounded-full bg-primary-fixed text-primary px-1.5 py-px text-[10px] font-bold uppercase tracking-wide leading-4 align-middle">Pro</span>;
}
