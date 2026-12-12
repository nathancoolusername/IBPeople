"use client";

import { useState, useTransition } from "react";
import { BadgeCheck } from "lucide-react";
import { applyAmbassadorCode } from "@/app/lib/actions/ambassador";

/**
 * /pro/join: "Got an ambassador's code?" The ambassador is credited when the
 * card is saved, and the student gets an extra coursework review.
 * `applied`: the ambassador's name when their link or code is already remembered.
 */
export function AmbassadorCodeBox({ applied }: { applied: string | null }) {
  const [name, setName] = useState(applied);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (name) {
    return (
      <p className="self-center inline-flex items-center gap-sm rounded-full bg-primary/10 px-md py-xs text-label-lg text-on-surface">
        <BadgeCheck size={18} className="text-primary shrink-0" aria-hidden="true" />
        Ambassador code from {name}: you get an extra IA, EE or TOK review when you join.
      </p>
    );
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="self-center text-label-lg font-semibold text-primary hover:underline cursor-pointer">
        Got an ambassador&apos;s code?
      </button>
    );
  }

  function submit(formData: FormData) {
    setError(null);
    start(async () => {
      const r = await applyAmbassadorCode(formData);
      if (!r.success) return setError(r.error);
      setName(r.data.name);
    });
  }

  return (
    <form action={submit} className="self-center w-full max-w-[460px] flex flex-col gap-xs">
      <div className="flex items-center gap-sm">
        <label htmlFor="ambassador-code" className="sr-only">Ambassador code</label>
        <input
          id="ambassador-code"
          name="code"
          required
          autoFocus
          maxLength={40}
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="Ambassador code, e.g. SARAH"
          className="min-w-0 flex-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-xs text-label-md uppercase tracking-wider text-on-surface"
        />
        <button type="submit" disabled={pending} className="rounded-lg bg-primary text-on-primary px-md py-xs text-label-md font-semibold hover:opacity-90 disabled:opacity-60">
          {pending ? "Checking…" : "Apply"}
        </button>
      </div>
      {error && <p role="alert" className="text-label-md text-error">{error}</p>}
    </form>
  );
}
