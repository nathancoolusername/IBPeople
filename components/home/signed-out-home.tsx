import DeadlineTeaser from "./signed-out/DeadlineTeaser";
import { FinalCta, Hero, LibrarySection, Loop, ProSection, Stats, StayOnTrack, TryIt } from "./system/sections";
import { WrappedSection } from "./system/WrappedSection";
import { AmbassadorsSection } from "./system/AmbassadorsSection";
import { freeReviewsOpen } from "@/lib/review/free";

// The signed-out homepage, led by practice (what students use most). Everything here is
// the same for every visitor (ISR, see app/page.tsx), so nothing reads
// per-user data (Wrapped shows a made-up sample month).
export default async function SignedOutHome() {
  // Free coursework reviews, while the budget lasts (cached with the page, hourly).
  const freeReview = await freeReviewsOpen().catch(() => false);
  return (
    <div className="flex flex-col">
      <Hero freeReview={freeReview} />
      <Stats />
      <TryIt />
      <ProSection freeReview={freeReview} />
      <Loop />
      <LibrarySection />
      <StayOnTrack />
      <DeadlineTeaser />
      <WrappedSection />
      <AmbassadorsSection />
      <FinalCta />
    </div>
  );
}
