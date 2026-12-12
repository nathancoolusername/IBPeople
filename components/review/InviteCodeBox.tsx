"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Ticket } from "lucide-react";
import { redeemInviteCode } from "@/app/lib/actions/invite";

/**
 * For a student in their first week who joined without their friend's link
 * counting (another browser, or they got the code by message): type the
 * code in and the friend gets their free review.
 */
export function InviteCodeBox() {
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const router = useRouter();

  function submit(formData: FormData) {
    setError(null);
    start(async () => {
      const r = await redeemInviteCode(formData);
      if (!r.success) return setError(r.error);
      setDone(true);
      router.refresh();
    });
  }

  if (done) {
    return (
      <p className="rounded-2xl bg-primary/10 px-lg py-md text-body-md text-on-surface inline-flex items-center gap-sm">
        <Check size={18} className="text-primary shrink-0" aria-hidden="true" /> Done. Whoever invited you has been thanked.
      </p>
    );
  }

  return (
    <section className="rounded-2xl bg-surface-container-lowest border border-outline-variant p-lg flex flex-col gap-sm">
      <div className="flex items-start gap-md">
        <span className="w-10 h-10 shrink-0 rounded-xl bg-primary-fixed text-on-primary-fixed flex items-center justify-center" aria-hidden="true">
          <Ticket size={18} />
        </span>
        <div className="flex flex-col gap-xs min-w-0">
          <h2 className="font-semibold text-on-surface">Did a friend or an ambassador invite you?</h2>
          <p className="text-body-md text-on-surface-variant">Enter their code. A friend gets a free coursework review for bringing you; an ambassador&apos;s code gives you an extra review.</p>
        </div>
      </div>
      <form action={submit} className="flex flex-wrap items-center gap-sm">
        <label htmlFor="friend-invite-code" className="sr-only">Invite or ambassador code</label>
        <input
          id="friend-invite-code"
          name="code"
          required
          maxLength={40}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="e.g. K7QM2XPA or SARAH"
          className="min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-xs text-label-md uppercase tracking-wider text-on-surface"
        />
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-xs rounded-lg bg-primary text-on-primary px-md py-xs text-label-md font-semibold hover:opacity-90 disabled:opacity-60"
        >
          {pending ? "Checking..." : "Apply code"}
        </button>
      </form>
      {error && <p className="text-label-md text-error">{error}</p>}
    </section>
  );
}
