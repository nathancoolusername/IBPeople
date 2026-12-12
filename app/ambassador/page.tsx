import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCurrentUserId } from "@/app/lib/get-current-user";
import { resolveOrigin } from "@/app/lib/resolveOrigin";
import { getAmbassadorStats, getAmbassadorWeeks, getMyAmbassador } from "@/lib/ambassadors";
import { AmbassadorView } from "@/components/ambassador/AmbassadorView";

export const metadata: Metadata = { title: "Your ambassador page", robots: { index: false } };

// An ambassador's own page (components/ambassador/AmbassadorView.tsx).
export default async function AmbassadorPage() {
  const uid = await getCurrentUserId();
  if (!uid) redirect(`/login?next=${encodeURIComponent("/ambassador")}`);
  const me = await getMyAmbassador(uid);
  if (!me) redirect("/ambassadors");
  const [[stats], weeks] = await Promise.all([getAmbassadorStats(uid), getAmbassadorWeeks(uid, 12)]);
  const link = `${resolveOrigin(await headers())}/a/${me.code}`;
  return <AmbassadorView me={me} stats={stats} weeks={weeks} link={link} />;
}
