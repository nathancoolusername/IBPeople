"use client";

import { useActionState } from "react";
import { CheckCircle2 } from "lucide-react";
import { applyToBeAmbassador } from "@/app/lib/actions/ambassador";
import { AMBASSADOR_YEARS } from "@/lib/ambassador-apply";
import { Spinner } from "@/components/spinner";

const field = "w-full min-w-0 rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-sm text-body-md text-on-surface";
const label = "flex flex-col gap-xs text-label-md font-semibold text-on-surface";

/** /ambassadors: apply to be an ambassador (signed in). Lands in Admin → Ambassadors. */
export function ApplyForm() {
  const [state, action, pending] = useActionState(applyToBeAmbassador, null);

  if (state?.success) return <Sent />;

  return (
    <form action={action} className="flex flex-col gap-md">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
        <label className={label}>
          School
          <input name="school" required minLength={2} maxLength={120} autoComplete="organization" className={field} />
        </label>
        <label className={label}>
          Country
          <input name="country" required minLength={2} maxLength={60} autoComplete="country-name" className={field} />
        </label>
        <label className={label}>
          Year
          <select name="year" required defaultValue="" className={field}>
            <option value="" disabled>
              Pick one
            </option>
            {AMBASSADOR_YEARS.map((y) => (
              <option key={y.value} value={y.value}>
                {y.label}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          <span>
            Instagram <span className="font-normal text-on-surface-variant">(optional, so we can DM you)</span>
          </span>
          <input name="instagram" maxLength={31} placeholder="@yourname" autoCapitalize="none" spellCheck={false} className={field} />
        </label>
      </div>
      <label className={label}>
        Why would you be a good ambassador?
        <textarea
          name="why"
          required
          minLength={20}
          maxLength={1500}
          rows={4}
          placeholder="How you'd tell people at your school about DiplomaHub: clubs, group chats, your year's Instagram…"
          className={field}
        />
      </label>
      {state && !state.success && (
        <p role="alert" className="text-body-md text-error">
          {state.error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="self-start inline-flex items-center gap-sm rounded-lg bg-primary px-lg py-sm text-label-md font-semibold text-on-primary hover:opacity-90 disabled:opacity-50 cursor-pointer"
      >
        {pending && <Spinner size={16} />}
        {pending ? "Sending…" : "Apply"}
      </button>
    </form>
  );
}

export function Sent({ again = false }: { again?: boolean }) {
  return (
    <div role="status" className="flex items-start gap-sm rounded-xl bg-primary-fixed/40 border border-primary px-md py-sm">
      <CheckCircle2 className="w-5 h-5 shrink-0 text-primary mt-0.5" aria-hidden />
      <p className="text-body-md text-on-surface">
        {again ? "We have your application." : "Application sent."} We read every one and get back to you with a notification, or on Instagram if you gave us
        your handle.
      </p>
    </div>
  );
}
