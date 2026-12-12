"use client";

import { useState, useTransition } from "react";
import { setAmbassadorBadgeShown } from "@/app/lib/actions/ambassador";

/** Show or hide the Ambassador badge (profile, leaderboards, /ambassadors). */
export function BadgeToggle({ shown }: { shown: boolean }) {
  const [on, setOn] = useState(shown);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <label className="flex items-start gap-sm cursor-pointer">
      <input
        type="checkbox"
        checked={on}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.checked;
          setOn(next);
          setError(null);
          start(async () => {
            const r = await setAmbassadorBadgeShown(next);
            if (!r.success) {
              setOn(!next);
              setError(r.error);
            }
          });
        }}
        className="mt-1 accent-primary"
      />
      <span className="flex flex-col">
        <span className="text-body-md font-semibold text-on-surface">Show my Ambassador badge</span>
        <span className="text-label-md text-on-surface-variant">On your profile, on leaderboards and on the ambassadors page.</span>
        {error && <span role="alert" className="text-label-md text-error">{error}</span>}
      </span>
    </label>
  );
}
