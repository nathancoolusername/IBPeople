import Link from "next/link";
import { Globe2 } from "lucide-react";
import { headers } from "next/headers";
import { getCurrentUserId } from "@/app/lib/get-current-user";
import { resolveOrigin } from "@/app/lib/resolveOrigin";
import { getAmbassadorStats, getMyAmbassador } from "@/lib/ambassadors";
import { CopyButton } from "@/components/codes/CopyButton";

/** Home, for ambassadors only: this week's numbers, their link and the way to their page. Nothing for everyone else. */
export async function AmbassadorHomeCard() {
  const uid = await getCurrentUserId();
  if (!uid) return null;
  const me = await getMyAmbassador(uid).catch(() => null);
  if (!me) return null;
  const [[stats], origin] = await Promise.all([getAmbassadorStats(uid).catch(() => [null]), headers().then(resolveOrigin)]);
  const link = `${origin}/a/${me.code}`;
  const trialEnds = me.confirmedAt ? null : new Date(me.trialEndsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "Europe/Dublin" });
  const numbers = [
    { value: stats?.accounts ?? 0, label: "brought in" },
    { value: stats?.active7d ?? 0, label: "active this week" },
    { value: stats?.pro ?? 0, label: "on DiplomaPro" },
  ];

  return (
    <section aria-labelledby="home-ambassador" className="rounded-2xl bg-surface-container-lowest border border-primary/50 px-lg py-md flex flex-col gap-md">
      <div className="flex flex-wrap items-center justify-between gap-sm">
        <h2 id="home-ambassador" className="flex items-center gap-sm font-semibold text-on-surface">
          <Globe2 size={18} className="text-primary" aria-hidden="true" />
          You&apos;re a DiplomaHub ambassador
          {trialEnds && <span className="text-label-md font-normal text-on-surface-variant">· trial month until {trialEnds}</span>}
        </h2>
        <Link href="/ambassador" className="text-label-md font-semibold text-primary hover:underline">
          Your ambassador page
        </Link>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-md md:gap-xl items-center">
        <div className="grid grid-cols-3 gap-md">
          {numbers.map((n) => (
            <div key={n.label} className="min-w-0">
              <p className="font-serif font-bold text-headline-md text-on-surface tabular-nums">{n.value}</p>
              <p className="text-label-sm text-on-surface-variant">{n.label}</p>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-sm min-w-0 md:border-l md:border-outline-variant md:pl-xl">
          <code className="flex-1 min-w-0 truncate rounded-lg bg-surface-container-low px-md py-sm text-label-md text-on-surface">{link}</code>
          <CopyButton text={link} label="Copy link" />
        </div>
      </div>
    </section>
  );
}
