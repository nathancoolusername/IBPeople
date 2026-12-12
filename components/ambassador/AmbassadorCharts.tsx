import { LineChart } from "@/components/admin/charts/LineChart";
import type { AmbassadorWeeks } from "@/lib/ambassadors";

/**
 * Running total (brought in, Pro) and active students, week by week: the
 * ambassador's own page ("you"), or Admin for one ambassador or all of them.
 */
export function AmbassadorCharts({ weeks, who = "you", columns = false }: { weeks: AmbassadorWeeks; who?: "you" | "they" | "all"; columns?: boolean }) {
  const t = {
    you: { brought: "Everyone you've brought in", active: "Students you brought in who used DiplomaHub that week.", empty: "Your chart starts when the first student uses your link or code." },
    they: { brought: "Everyone they've brought in", active: "Students they brought in who used DiplomaHub that week.", empty: "Nobody has used their link or code yet." },
    all: { brought: "Everyone ambassadors brought in", active: "Students any ambassador brought in who used DiplomaHub that week.", empty: "Nobody has used an ambassador's link or code yet." },
  }[who];
  const series = (values: number[]) => weeks.weeks.map((date, i) => ({ date, count: values[i] }));
  const empty = (weeks.brought.at(-1) ?? 0) === 0;
  return (
    <section className={columns ? "grid grid-cols-1 xl:grid-cols-2 gap-md" : "flex flex-col gap-md"} aria-label="Week by week">
      <ChartCard title={t.brought} detail="Running total by week, and how many of them signed up for DiplomaPro.">
        {empty ? (
          <EmptyChart text={t.empty} />
        ) : (
          <LineChart
            series={[
              { key: "brought", label: "Brought in", color: "var(--color-chart-1)", data: series(weeks.brought) },
              { key: "pro", label: "Signed up for Pro", color: "var(--color-chart-2)", data: series(weeks.pro) },
            ]}
          />
        )}
      </ChartCard>
      <ChartCard title="Active each week" detail={t.active}>
        {empty ? <EmptyChart text={t.empty} /> : <LineChart series={[{ key: "active", label: "Active students", color: "var(--color-chart-1)", data: series(weeks.active) }]} />}
      </ChartCard>
    </section>
  );
}

function ChartCard({ title, detail, children }: { title: string; detail: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-surface-container-lowest border border-outline-variant p-lg flex flex-col gap-sm min-w-0">
      <div>
        <h2 className="font-semibold text-on-surface">{title}</h2>
        <p className="text-label-md text-on-surface-variant">{detail}</p>
      </div>
      {children}
    </div>
  );
}

function EmptyChart({ text }: { text: string }) {
  return (
    <p className="rounded-xl border border-dashed border-outline-variant px-md py-xl text-center text-body-md text-on-surface-variant">
      {text}
    </p>
  );
}
