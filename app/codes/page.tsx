import { redirect } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { getCurrentUserId } from "@/app/lib/get-current-user";
import { isAdmin } from "@/app/lib/admin";
import { getMyCodes, getSharingStats } from "@/lib/data";
import { formatCode, normalizeCode } from "@/lib/codes";
import { ambassadorForCode, getMyAmbassador, parseAmbassadorCode } from "@/lib/ambassadors";
import { INVITE_CODE_RE, getInviteCode, inviterFor, parseInviteCode } from "@/lib/review/free";
import { OtherCodes } from "@/components/codes/OtherCodes";
import { CopyButton } from "@/components/codes/CopyButton";
import Link from "next/link";
import { RedeemBox } from "@/components/codes/RedeemBox";
import { ShareableTypes } from "@/components/codes/ShareableTypes";
import { MyCodesList } from "@/components/codes/MyCodesList";
import { CodesLanding } from "@/components/codes/CodesLanding";
import { SharingReward } from "@/components/codes/SharingReward";

type Props = { searchParams: Promise<{ c?: string; set?: string }> };

function codeFrom(raw: unknown): string {
  return typeof raw === "string" ? normalizeCode(raw).slice(0, 16) : "";
}

// A shared link unfurls as a card with the code on it (app/codes/og). Never
// indexed: codes are for the people they're sent to.
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const code = codeFrom((await searchParams).c);
  const title = code ? `Code ${formatCode(code)}` : "Codes";
  const description = code
    ? "Someone shared a practice set or study plan with you on DiplomaHub. Open the link to add it to your account."
    : "Share practice sets, Hub items and whole revision plans with one short code.";
  const image = { url: `/codes/og${code ? `?c=${code}` : ""}`, width: 1200, height: 630, alt: code ? `DiplomaHub code ${formatCode(code)}` : "DiplomaHub codes" };
  return {
    title,
    description,
    robots: { index: false },
    alternates: { canonical: "/codes" },
    openGraph: { title: `${title} · DiplomaHub`, description, url: code ? `/codes?c=${code}` : "/codes", images: [image] },
    twitter: { card: "summary_large_image", title: `${title} · DiplomaHub`, description, images: [image.url] },
  };
}

// Codes: redeem any code (top), the sharing reward, what can be shared, and
// the codes you've made. Signed-out visitors (usually a friend who opened a
// shared link) get a landing page that signs them up with the code kept.
export default async function CodesPage({ searchParams }: Props) {
  const sp = await searchParams;
  const code = codeFrom(sp.c);
  // An ambassador's code wins over the length rules below ("maxi" is not a
  // Deadline room). Signed out: their /a/ link (sign-up with the extra
  // review). Signed in: the box below, which checks ambassador codes first.
  const ambCode = parseAmbassadorCode(sp.c);
  const amb = ambCode ? await ambassadorForCode(ambCode) : null;
  if (amb && !(await getCurrentUserId())) redirect(`/a/${ambCode}`);
  // A friend's invite code (8 characters) signed out: their invite link, so
  // the new account gets the free review and the friend is credited.
  const invite = !amb ? parseInviteCode(sp.c) : null;
  if (invite && INVITE_CODE_RE.test(invite) && !(await getCurrentUserId()) && (await inviterFor(invite))) redirect(`/invite/${invite}`);
  // 6 characters is a squad code, or an older practice set code: try the squad
  // first; its page sends a non-squad code back here with set=1.
  if (!amb && code.length === 6 && sp.set !== "1") redirect(`/squads/join/${code}`);
  // 4 characters is a Deadline room.
  if (!amb && code.length === 4) redirect(`/play/deadline/${code}?via=code`);
  const userId = await getCurrentUserId();
  if (!userId) return <CodesLanding code={code} />;

  const [codes, stats, h, inviteCode, myAmb] = await Promise.all([
    getMyCodes(),
    getSharingStats(),
    headers(),
    getInviteCode(userId).catch(() => null),
    getMyAmbassador(userId).catch(() => null),
  ]);
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "diplomahub.com";
  const origin = `${h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
  // Server components render once per request: a fixed "now" keeps statuses stable.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();

  return (
    <div className="max-w-[900px] mx-auto px-md py-xl flex flex-col gap-xl">
      <header className="flex flex-col gap-sm">
        <h1 className="font-serif font-bold text-headline-lg md:text-display-lg text-on-surface">Codes</h1>
        <p className="text-body-lg text-on-surface-variant">
          Every code goes in this box: shared sets and plans, a friend&apos;s or an ambassador&apos;s code, squads and Deadline rooms. Below are the ones
          you&apos;ve shared.
        </p>
      </header>

      <RedeemBox initialCode={amb && ambCode ? ambCode : code} />

      {stats && <SharingReward stats={stats} isUnlimited={isAdmin(userId)} />}

      <section className="flex flex-col gap-md" aria-labelledby="shareable">
        <h2 id="shareable" className="font-serif font-bold text-headline-md text-on-surface">
          What you can share
        </h2>
        <ShareableTypes />
      </section>

      {(inviteCode || myAmb) && (
        <section className="flex flex-col gap-md" aria-labelledby="review-codes">
          <div className="flex flex-col gap-xs">
            <h2 id="review-codes" className="font-serif font-bold text-headline-md text-on-surface">
              Your code for a free review
            </h2>
            <p className="text-body-md text-on-surface-variant">
              {myAmb
                ? "Your ambassador code: whoever signs up or joins DiplomaPro with it gets an extra IA, EE or TOK review, and counts for you."
                : "Friends who sign up with it get a free IA, EE or TOK review."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
            <span className="font-mono font-bold tracking-widest text-headline-sm text-primary uppercase break-all">{myAmb ? myAmb.code : inviteCode}</span>
            <CopyButton text={myAmb ? `${origin}/a/${myAmb.code}` : `${origin}/invite/${inviteCode}`} label="Copy link" />
            {myAmb && (
              <Link href="/ambassador" className="text-label-md font-semibold text-primary hover:underline">
                Your ambassador page
              </Link>
            )}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-md" aria-labelledby="other-codes">
        <h2 id="other-codes" className="font-serif font-bold text-headline-md text-on-surface">
          Other codes that work here
        </h2>
        <OtherCodes />
      </section>

      <section className="flex flex-col gap-md" aria-labelledby="my-codes">
        <div className="flex items-end justify-between gap-md">
          <h2 id="my-codes" className="font-serif font-bold text-headline-md text-on-surface">
            My codes
          </h2>
          {codes.length > 0 && (
            <p className="text-label-md text-on-surface-variant tabular-nums">
              {codes.reduce((n, c) => n + c.useCount, 0)} uses in total
            </p>
          )}
        </div>
        <MyCodesList codes={codes} origin={origin} now={now} />
      </section>
    </div>
  );
}
