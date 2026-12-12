import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Globe2, MessageCircle } from "lucide-react";
import { initialsFor } from "@/app/lib/initials";
import { getMyAmbassador, getMyAmbassadorApplication, getPublicAmbassadors } from "@/lib/ambassadors";
import { getCurrentUserId } from "@/app/lib/get-current-user";
import { ApplyForm, Sent } from "@/components/ambassador/ApplyForm";

// How students ask to become an ambassador. ig.me opens a DM in the app on phones.
const INSTAGRAM_HANDLE = "the_diplomahub";
const INSTAGRAM_DM = `https://ig.me/m/${INSTAGRAM_HANDLE}`;

export const metadata: Metadata = {
  title: "Ambassadors",
  description: "IB students around the world who help others find DiplomaHub.",
};

// Public list of current ambassadors who show their badge (public_ambassadors),
// and the application form (signed in) or a DM on Instagram.
export default async function AmbassadorsPage() {
  const [ambassadors, uid] = await Promise.all([getPublicAmbassadors(), getCurrentUserId()]);
  const [me, application] = uid ? await Promise.all([getMyAmbassador(uid), getMyAmbassadorApplication(uid).catch(() => null)]) : [null, null];
  const countries = new Set(ambassadors.map((a) => a.country).filter(Boolean)).size;

  return (
    <div className="max-w-[1100px] mx-auto px-md py-xl flex flex-col gap-lg">
      <header className="flex flex-col gap-sm">
        <p className="text-label-md font-semibold text-primary uppercase tracking-wide inline-flex items-center gap-xs">
          <Globe2 size={14} aria-hidden="true" /> DiplomaHub ambassadors
        </p>
        <h1 className="font-serif font-bold text-headline-lg md:text-display-lg text-on-surface">IB students helping IB students</h1>
        <p className="text-body-lg text-on-surface-variant max-w-[720px]">
          Ambassadors bring DiplomaHub to their school. Got a code from one of them? Use it when you sign up or join DiplomaPro and you get an extra IA, EE
          or TOK review.
        </p>
        {ambassadors.length > 1 && countries > 1 && (
          <p className="text-label-lg font-semibold text-on-surface">
            {ambassadors.length} ambassadors in {countries} countries
          </p>
        )}
      </header>

      {ambassadors.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-outline-variant p-xl text-center text-body-lg text-on-surface-variant">
          Our first ambassadors are starting soon.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-md sm:grid-cols-2 lg:grid-cols-3">
          {ambassadors.map((a) => (
            <li key={a.userId} className="min-w-0">
              <Link
                href={`/profile/${a.userId}`}
                className="h-full min-w-0 flex items-center gap-md rounded-2xl bg-surface-container-lowest border border-outline-variant p-lg hover:border-primary transition-colors"
              >
                {a.avatarUrl ? (
                  <Image src={a.avatarUrl} alt="" width={56} height={56} className="w-14 h-14 rounded-full object-cover shrink-0" />
                ) : (
                  <span className="w-14 h-14 shrink-0 rounded-full bg-surface-container flex items-center justify-center text-primary font-bold" aria-hidden="true">
                    {initialsFor(a.displayName)}
                  </span>
                )}
                <span className="flex flex-col min-w-0">
                  <span className="font-semibold text-on-surface [overflow-wrap:anywhere]">{a.displayName}</span>
                  {(a.school || a.country) && (
                    <span className="text-body-md text-on-surface-variant [overflow-wrap:anywhere]">{[a.school, a.country].filter(Boolean).join(" · ")}</span>
                  )}
                  <span className="text-label-sm text-on-surface-variant">
                    Since {new Date(a.startedAt).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "Europe/Dublin" })}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <section
        id="join"
        className="scroll-mt-24 rounded-2xl bg-surface-container-lowest border border-outline-variant p-lg flex flex-col gap-md"
        aria-labelledby="join-heading"
      >
        <div className="flex flex-col gap-xs">
          <h2 id="join-heading" className="font-semibold text-on-surface text-title-lg">
            Want to be an ambassador at your school?
          </h2>
          <ul className="flex flex-col gap-xs text-body-md text-on-surface-variant list-disc pl-lg">
            <li>DiplomaPro free, and the Ambassador badge on your profile and the leaderboards.</li>
            <li>
              <span className="font-semibold text-on-surface">Good for CAS:</span>{" "}telling your school about DiplomaHub, running a session or helping younger students with it can be CAS.
            </li>
            <li>
              <span className="font-semibold text-on-surface">Good for uni:</span>{" "}leadership you can write about in your application, and a reference
              letter from DiplomaHub once 10 students you brought in are on DiplomaPro.
            </li>
            <li>You start with a trial month; if it goes well, it&apos;s the year.</li>
          </ul>
        </div>

        {me ? (
          <div className="flex flex-col gap-sm">
            <p className="text-body-md text-on-surface">You&apos;re already an ambassador.</p>
            <Link href="/ambassador" className="self-start rounded-lg bg-primary px-md py-sm text-label-md font-semibold text-on-primary hover:opacity-90">
              Your ambassador page
            </Link>
          </div>
        ) : application?.status === "pending" ? (
          <Sent again />
        ) : uid ? (
          <ApplyForm />
        ) : (
          <Link
            href={`/login?next=${encodeURIComponent("/ambassadors#join")}`}
            className="self-start rounded-lg bg-primary px-md py-sm text-label-md font-semibold text-on-primary hover:opacity-90"
          >
            Log in to apply
          </Link>
        )}

        {!me && (
          <p className="text-label-md text-on-surface-variant inline-flex flex-wrap items-center gap-xs">
            <MessageCircle className="w-4 h-4" aria-hidden />
            Questions first? DM us on Instagram:
            <a href={INSTAGRAM_DM} target="_blank" rel="noopener noreferrer" className="font-semibold text-primary hover:underline">
              @{INSTAGRAM_HANDLE}
            </a>
          </p>
        )}
      </section>
    </div>
  );
}
