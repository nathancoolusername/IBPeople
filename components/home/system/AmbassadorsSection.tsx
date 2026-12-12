import Image from "next/image";
import Link from "next/link";
import { Globe2, Ticket } from "lucide-react";
import { initialsFor } from "@/app/lib/initials";
import { getPublicAmbassadors } from "@/lib/ambassadors";
import { eyebrow, h2 } from "./sections";

// Signed-out homepage: the ambassadors, what their code gets you, and how to
// become one. The page is ISR, so this reads no cookies; the list is public.
export async function AmbassadorsSection() {
  const ambassadors = await getPublicAmbassadors().catch(() => []);
  const shown = ambassadors.slice(0, 8);
  const countries = new Set(ambassadors.map((a) => a.country).filter(Boolean)).size;

  return (
    <section className="px-md py-20 bg-surface-container-low" aria-labelledby="home-ambassadors">
      <div className="max-w-[1100px] mx-auto flex flex-col gap-xl">
        <div className="text-center flex flex-col gap-sm max-w-180 mx-auto">
          <p className={`${eyebrow} inline-flex items-center justify-center gap-xs`}>
            <Globe2 size={14} aria-hidden="true" /> DiplomaHub ambassadors
          </p>
          <h2 id="home-ambassadors" className={h2}>
            IB students helping IB students.
          </h2>
          <p className="text-body-lg text-on-surface-variant">
            Ambassadors bring DiplomaHub to their school
            {ambassadors.length > 1 && countries > 1 ? `, in ${countries} countries so far` : ""}. Got a code from one of them? Use it when you sign up and you
            get an extra IA, EE or TOK review.
          </p>
        </div>

        {shown.length > 0 && (
          <ul className="flex flex-wrap justify-center gap-md">
            {shown.map((a) => (
              <li key={a.userId} className="min-w-0 max-w-full">
                <Link
                  href={`/profile/${a.userId}`}
                  className="flex items-center gap-sm rounded-full bg-surface-container-lowest border border-outline-variant py-xs pl-xs pr-md hover:border-primary transition-colors max-w-full"
                >
                  {a.avatarUrl ? (
                    <Image src={a.avatarUrl} alt="" width={40} height={40} className="w-10 h-10 rounded-full object-cover shrink-0" />
                  ) : (
                    <span className="w-10 h-10 shrink-0 rounded-full bg-surface-container flex items-center justify-center text-primary font-bold text-label-md" aria-hidden="true">
                      {initialsFor(a.displayName)}
                    </span>
                  )}
                  <span className="flex flex-col min-w-0">
                    <span className="font-semibold text-on-surface truncate">{a.displayName}</span>
                    {a.country && <span className="text-label-sm text-on-surface-variant truncate">{a.country}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap justify-center gap-sm">
          <Link href="/codes" className="inline-flex items-center gap-sm rounded-full bg-primary text-on-primary px-lg py-sm font-semibold hover:bg-primary/90">
            <Ticket size={18} aria-hidden="true" /> I have a code
          </Link>
          <Link
            href="/ambassadors#join"
            className="inline-flex items-center gap-sm rounded-full border border-outline-variant bg-surface-container-lowest px-lg py-sm font-semibold text-on-surface hover:border-primary hover:text-primary"
          >
            Become an ambassador
          </Link>
        </div>
        <p className="text-center text-label-md text-on-surface-variant">
          Ambassadors get DiplomaPro free, something to log for CAS, and leadership for their uni applications.
        </p>
      </div>
    </section>
  );
}
