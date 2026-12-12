import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { AmbassadorView } from "@/components/ambassador/AmbassadorView";
import { ApplyForm, Sent } from "@/components/ambassador/ApplyForm";

export const metadata: Metadata = { title: "Ambassador page (demo)", robots: { index: false } };

type Props = { searchParams: Promise<{ v?: string }> };

// /ambassador as a signed-in ambassador sees it, with made-up numbers, without
// signing in. ?v=new: a brand-new ambassador (nobody yet). ?v=confirmed:
// confirmed, both milestones reached. ?v=apply: the application form (sending
// it needs a login). Default: on the trial month, 3 weeks in.
// Dev only. The badge switch won't save here.
export default async function AmbassadorPageDemo({ searchParams }: Props) {
  if (process.env.NODE_ENV === "production") notFound();
  const v = (await searchParams).v;
  if (v === "apply") {
    return (
      <div className="max-w-[1100px] mx-auto px-md py-xl flex flex-col gap-lg">
        <h1 className="font-serif font-bold text-headline-lg text-on-surface">Application form (demo)</h1>
        <ApplyForm />
        <Sent again />
      </div>
    );
  }
  const DAY = 86_400_000;
  const monday = Date.UTC(2026, 11, 7);
  const weeks = Array.from({ length: 12 }, (_, i) => new Date(monday - (11 - i) * 7 * DAY).toISOString().slice(0, 10));
  const zero = weeks.map(() => 0);

  const me = {
    userId: "demo",
    code: "sarah",
    school: "Lycée International",
    country: "France",
    showBadge: true,
    note: null,
    letterSentAt: null,
    startedAt: "2026-11-21T10:00:00Z",
    endedAt: null,
    trialEndsAt: "2027-01-11T10:00:00Z",
    confirmedAt: v === "confirmed" ? "2026-12-12T10:00:00Z" : null,
  };
  const empty = v === "new";
  const big = v === "confirmed";
  const stats = empty
    ? null
    : { userId: "demo", brought: big ? 31 : 18, accounts: big ? 27 : 16, pro: big ? 12 : 5, proNow: big ? 11 : 4, paying: big ? 10 : 0, active7d: big ? 19 : 11, active30d: big ? 25 : 15 };
  const weekly = empty
    ? { weeks, brought: zero, pro: zero, active: zero }
    : big
      ? { weeks, brought: [0, 0, 2, 5, 8, 11, 14, 18, 22, 25, 28, 31], pro: [0, 0, 0, 1, 2, 3, 5, 6, 8, 9, 11, 12], active: [0, 0, 2, 4, 6, 8, 10, 12, 14, 15, 17, 19] }
      : { weeks, brought: [0, 0, 0, 0, 0, 0, 0, 2, 5, 9, 14, 18], pro: [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 4, 5], active: [0, 0, 0, 0, 0, 0, 0, 2, 4, 7, 9, 11] };

  return <AmbassadorView me={me} stats={stats} weeks={weekly} link="https://www.diplomahub.org/a/sarah" />;
}
