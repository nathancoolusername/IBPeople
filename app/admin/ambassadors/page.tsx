import Link from "next/link";
import { getAmbassadorApplications, getAmbassadorBrought, getAmbassadorsAdmin } from "@/app/lib/actions/admin-ambassadors";
import { AddAmbassador, AmbassadorActions, ApplicationActions } from "@/components/admin/AmbassadorsManager";
import { AMBASSADOR_YEARS } from "@/lib/ambassador-apply";
import { Empty, PageHeader, Panel, StatCard, StatGrid, StatsError } from "@/components/admin/ui";
import { LETTER_AT, REVIEW_BONUS_AT, getAmbassadorWeeks } from "@/lib/ambassadors";
import { AmbassadorCharts } from "@/components/ambassador/AmbassadorCharts";
import { BarChart } from "@/components/admin/charts/BarChart";

type Props = { searchParams: Promise<{ a?: string }> };

const th = "px-md py-sm text-label-sm font-semibold text-on-surface-variant uppercase whitespace-nowrap";
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
// A first guess at their code from their name ("Sarah Lee" → "sarah"); Admin can change it.
const suggestCode = (name: string) => {
  const first = (name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/\s+/)[0] ?? "").replace(/[^a-z0-9]/g, "").slice(0, 16);
  return /^[a-z][a-z0-9]{2,15}$/.test(first) ? first : "";
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Admin → Ambassadors: who they are, what they've brought in (accounts,
// active students, Pro sign-ups, paying), milestones, and the people behind
// one ambassador's numbers (?a=<id>).
export default async function AdminAmbassadorsPage({ searchParams }: Props) {
  const raw = (await searchParams).a;
  const selected = raw && UUID.test(raw) ? raw : null;
  const [result, brought, applied] = await Promise.all([
    getAmbassadorsAdmin(),
    selected ? getAmbassadorBrought(selected) : Promise.resolve(null),
    getAmbassadorApplications(),
  ]);
  const applications = applied.success ? applied.data : [];
  const header = (
    <PageHeader
      title="Ambassadors"
      description={`Students who bring DiplomaHub to their school. They start with a trial month (a month of Pro, the badge and a code: /a/<code>, or typed on /codes); confirm them for a year of Pro, or they stop when the month ends. Whoever comes in with a code gets an extra review. ${REVIEW_BONUS_AT} Pro sign-ups unlock 2 extra reviews for them; ${LETTER_AT} paying unlock the reference letter.`}
    />
  );
  if (!result.success) {
    return (
      <>
        {header}
        <StatsError error={result.error} />
      </>
    );
  }

  const rows = result.data;
  const current = rows.filter((r) => !r.endedAt && !r.lapsed);
  const onTrial = current.filter((r) => !r.confirmedAt).length;
  const sum = (k: "accounts" | "active7d" | "pro" | "paying") => rows.reduce((n, r) => n + (r.stats?.[k] ?? 0), 0);
  const selectedRow = rows.find((r) => r.userId === selected);
  // Only after getAmbassadorsAdmin passed its admin check.
  const weeks = await getAmbassadorWeeks(selectedRow ? selectedRow.userId : null, 12);
  const perAmbassador = [...rows]
    .filter((r) => !r.endedAt)
    .sort((a, b) => (b.stats?.brought ?? 0) - (a.stats?.brought ?? 0))
    .slice(0, 15);

  return (
    <>
      {header}
      <StatGrid>
        <StatCard
          accent
          label="Ambassadors"
          value={current.length}
          hint={`${onTrial} on their trial month · ${new Set(current.map((r) => r.country).filter(Boolean)).size} countries`}
        />
        <StatCard label="Accounts they brought" value={sum("accounts")} />
        <StatCard label="Active this week" value={sum("active7d")} hint="of everyone they brought in" />
        <StatCard label="Pro sign-ups" value={sum("pro")} hint={`${sum("paying")} paying`} />
      </StatGrid>

      <Panel
        title={selectedRow ? `Week by week: ${selectedRow.displayName}` : "Week by week: all ambassadors"}
        description={selectedRow ? "The last 12 weeks for this ambassador. Clear the selection for everyone together." : "The last 12 weeks, everyone together. Click an ambassador's name below for theirs."}
      >
        {selectedRow && (
          <Link href="/admin/ambassadors" className="self-start text-label-md font-semibold text-primary hover:underline">
            Show all ambassadors
          </Link>
        )}
        <AmbassadorCharts weeks={weeks} who={selectedRow ? "they" : "all"} columns />
      </Panel>

      {perAmbassador.length > 1 && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-md">
          <Panel title="Brought in, per ambassador" description="Everyone who came in with their link or code.">
            <BarChart color="var(--color-chart-1)" data={perAmbassador.map((r) => ({ label: r.displayName, value: r.stats?.brought ?? 0 }))} />
          </Panel>
          <Panel title="Active this week, per ambassador" description="Of everyone they brought in, who used DiplomaHub in the last 7 days.">
            <BarChart color="var(--color-chart-2)" data={perAmbassador.map((r) => ({ label: r.displayName, value: r.stats?.active7d ?? 0 }))} />
          </Panel>
        </div>
      )}

      {applications.length > 0 && (
        <Panel
          title={`Applications (${applications.length})`}
          description="From the form on /ambassadors, oldest first. Make ambassador starts their trial month (code, school and country filled in from what they wrote); Decline sends them a kind notification."
        >
          <ul className="flex flex-col gap-md">
            {applications.map((a) => (
              <li key={a.id} className="rounded-2xl border border-outline-variant p-md flex flex-col gap-sm min-w-0">
                <div className="flex flex-wrap items-start justify-between gap-sm">
                  <div className="min-w-0">
                    <p className="font-semibold text-on-surface">
                      {a.displayName} <span className="font-normal text-label-sm text-on-surface-variant break-all">{a.email}</span>
                    </p>
                    <p className="text-label-md text-on-surface-variant break-words">
                      {a.school} · {a.country} · {AMBASSADOR_YEARS.find((y) => y.value === a.year)?.label ?? a.year}
                      {a.instagram && (
                        <>
                          {" · "}
                          <a href={`https://instagram.com/${a.instagram}`} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                            @{a.instagram}
                          </a>
                        </>
                      )}
                    </p>
                  </div>
                  <p className="text-label-sm text-on-surface-variant">{shortDate(a.createdAt)}</p>
                </div>
                <p className="text-body-md text-on-surface whitespace-pre-line break-words">{a.why}</p>
                <ApplicationActions
                  id={a.id}
                  initial={{
                    user: { id: a.userId, displayName: a.displayName, email: a.email, isPro: false, expiresAt: null },
                    school: a.school,
                    country: a.country,
                    code: suggestCode(a.displayName),
                    note: `Applied ${shortDate(a.createdAt)}`,
                  }}
                />
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <Panel title="Add an ambassador" description="Starts their trial month: a month of Pro now and a notification with a link to their ambassador page (/ambassador). Confirm them below for the year.">
        <AddAmbassador />
      </Panel>

      <Panel title="All ambassadors" description="Active = visited DiplomaHub in the last 7 / 30 days. Pro = ever signed up; paying = charged. Click a name for the students behind the numbers.">
        {rows.length === 0 ? (
          <Empty>No ambassadors yet. Add your first two above.</Empty>
        ) : (
          <ul className="flex flex-col gap-md">
            {rows.map((r) => {
              const s = r.stats;
              const letterDue = (s?.paying ?? 0) >= LETTER_AT && !r.letterSentAt;
              const numbers = [
                { label: "Accounts", value: s?.accounts ?? 0 },
                { label: "Active 7d", value: s?.active7d ?? 0 },
                { label: "Active 30d", value: s?.active30d ?? 0 },
                { label: "Pro", value: s?.pro ?? 0, hint: s && s.proNow !== s.pro ? `${s.proNow} now` : undefined },
                { label: "Paying", value: s?.paying ?? 0 },
              ];
              return (
                <li
                  key={r.userId}
                  className={`rounded-2xl border p-md flex flex-col gap-md min-w-0 ${r.userId === selected ? "border-primary bg-primary-fixed/30" : "border-outline-variant"} ${r.endedAt || r.lapsed ? "opacity-60" : ""}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-sm">
                    <div className="min-w-0">
                      <Link href={`/admin/ambassadors?a=${r.userId}`} className="font-semibold text-on-surface hover:text-primary">
                        {r.displayName}
                      </Link>
                      <span className="ml-sm rounded-md bg-surface-container px-xs font-mono text-label-sm uppercase text-on-surface">{r.code}</span>
                      <p className="text-label-sm text-on-surface-variant break-words">
                        {[r.school, r.country].filter(Boolean).join(" · ") || "No school or country"} · since {shortDate(r.startedAt)}
                        {!r.showBadge && " · badge hidden"}
                      </p>
                      {r.note && <p className="text-label-sm text-on-surface-variant italic break-words">{r.note}</p>}
                    </div>
                    <p className="text-label-md text-right">
                      {r.endedAt ? (
                        "Ended"
                      ) : r.confirmedAt ? (
                        <span className="font-semibold text-primary">Confirmed</span>
                      ) : r.lapsed ? (
                        <span className="font-semibold text-error">Trial over</span>
                      ) : (
                        <>
                          <span className="font-semibold">Trial until {shortDate(r.trialEndsAt)}</span>
                          <br />
                          <span className="text-on-surface-variant">{r.trialDaysLeft} days left</span>
                        </>
                      )}
                    </p>
                  </div>

                  <dl className="grid grid-cols-3 sm:grid-cols-5 gap-sm">
                    {numbers.map((n) => (
                      <div key={n.label} className="rounded-xl bg-surface-container-low px-sm py-xs min-w-0">
                        <dt className="text-label-sm text-on-surface-variant">{n.label}</dt>
                        <dd className="font-semibold tabular-nums text-on-surface">
                          {n.value}
                          {n.hint && <span className="ml-xs text-label-sm font-normal text-on-surface-variant">({n.hint})</span>}
                        </dd>
                      </div>
                    ))}
                  </dl>

                  <div className="flex flex-wrap items-start justify-between gap-sm">
                    <p className="text-label-md text-on-surface-variant">
                      Pro until {r.proUntil ? (r.proUntil === "infinity" ? "always" : shortDate(r.proUntil)) : "– (no Pro)"} · Letter:{" "}
                      {r.letterSentAt ? `sent ${shortDate(r.letterSentAt)}` : letterDue ? <span className="font-semibold text-error">due</span> : `${s?.paying ?? 0}/${LETTER_AT} paying`}
                    </p>
                    <AmbassadorActions
                      userId={r.userId}
                      name={r.displayName}
                      ended={!!r.endedAt}
                      confirmed={!!r.confirmedAt}
                      letterSent={!!r.letterSentAt}
                      school={r.school}
                      country={r.country}
                      note={r.note}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      {selectedRow && (
        <Panel title={`Brought in by ${selectedRow.displayName}`} description="Newest first. Only you see names; the ambassador only sees counts.">
          {!brought || !brought.success ? (
            <StatsError error={brought && !brought.success ? brought.error : "Not loaded"} />
          ) : brought.data.length === 0 ? (
            <Empty>Nobody yet.</Empty>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-outline-variant">
                    <th className={th}>Student</th>
                    <th className={th}>How</th>
                    <th className={th}>Joined</th>
                    <th className={th}>Pro</th>
                    <th className={th}>Last active</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {brought.data.map((b) => (
                    <tr key={b.userId}>
                      <td className="px-md py-sm">
                        <Link href={`/admin/users?q=${b.userId}`} className="font-semibold text-on-surface hover:text-primary">
                          {b.displayName}
                        </Link>
                      </td>
                      <td className="px-md py-sm text-label-md">
                        {b.via === "pro" ? "Code at Pro sign-up" : b.via === "code" ? "Typed the code" : "Link"}
                        {!b.newAccount && " · existing account"}
                      </td>
                      <td className="px-md py-sm text-label-md whitespace-nowrap">{shortDate(b.joinedAt)}</td>
                      <td className="px-md py-sm text-label-md whitespace-nowrap">{b.proAt ? shortDate(b.proAt) : "–"}</td>
                      <td className="px-md py-sm text-label-md whitespace-nowrap">{b.lastActive ? shortDate(b.lastActive) : "Not in 90 days"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </>
  );
}
