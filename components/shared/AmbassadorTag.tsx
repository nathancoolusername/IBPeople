/** The small "Ambassador" tag after a student's name on leaderboards (public_ambassadors). */
export function AmbassadorTag() {
  return (
    <span
      title="DiplomaHub ambassador"
      className="ml-xs inline-flex items-center rounded-full bg-secondary-container text-on-secondary-container px-1.5 py-px text-[10px] font-bold uppercase tracking-wide leading-4 align-middle"
    >
      <span aria-hidden="true">Ambassador</span>
      <span className="sr-only">DiplomaHub ambassador</span>
    </span>
  );
}
