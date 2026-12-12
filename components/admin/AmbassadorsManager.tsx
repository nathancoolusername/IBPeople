"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { searchUsersForPro, type ProUserHit } from "@/app/lib/actions/admin-pro";
import { addAmbassador, confirmAmbassador, declineApplication, endAmbassador, markLetterSent, renewAmbassadorPro, updateAmbassador } from "@/app/lib/actions/admin-ambassadors";

const input = "border border-outline-variant rounded-lg px-md py-sm bg-surface-container-lowest";

/**
 * Make a student an ambassador: find them, pick their code, school and country.
 * From an application, `initial` fills in the student and what they wrote.
 */
export function AddAmbassador({ initial }: { initial?: { user: ProUserHit; school: string; country: string; code: string; note: string } } = {}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<ProUserHit[]>([]);
  const [picked, setPicked] = useState<ProUserHit | null>(initial?.user ?? null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    if (picked) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const res = await searchUsersForPro(query);
      if (!cancelled) setHits(res.success ? res.data : []);
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, picked]);

  function submit(formData: FormData) {
    if (!picked) return;
    setMessage(null);
    start(async () => {
      const res = await addAmbassador({
        userId: picked.id,
        code: String(formData.get("code") ?? ""),
        school: String(formData.get("school") ?? ""),
        country: String(formData.get("country") ?? ""),
        note: String(formData.get("note") ?? ""),
      });
      if (!res.success) return setMessage({ ok: false, text: res.error });
      setMessage({ ok: true, text: `${picked.displayName} is on their ambassador trial month, with a month of Pro. They've been notified.` });
      if (!initial) setPicked(null);
      setQuery("");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-md">
      {picked ? (
        <div className="flex flex-wrap items-center justify-between gap-sm rounded-xl border border-primary bg-primary-fixed/40 px-md py-sm max-w-160">
          <span className="flex flex-col">
            <span className="font-semibold text-on-surface">{picked.displayName}</span>
            <span className="text-label-sm text-on-surface-variant break-all">{picked.email}</span>
          </span>
          {!initial && (
            <button type="button" onClick={() => setPicked(null)} className="text-label-md font-semibold text-primary cursor-pointer hover:underline">
              Change
            </button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-xs">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or email…" aria-label="Find a student" className={`${input} w-full max-w-100`} />
          {hits.length > 0 && (
            <ul className="flex flex-col rounded-xl border border-outline-variant divide-y divide-outline-variant max-w-100">
              {hits.map((h) => (
                <li key={h.id}>
                  <button type="button" onClick={() => setPicked(h)} className="w-full text-left px-md py-sm hover:bg-surface-container cursor-pointer flex flex-col">
                    <span className="font-semibold text-on-surface">{h.displayName}</span>
                    <span className="text-label-sm text-on-surface-variant break-all">{h.email}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {picked && (
        <form action={submit} className="flex flex-wrap items-end gap-md">
          <label className="flex flex-col gap-xs">
            <span className="text-label-md font-semibold text-on-surface-variant">Code</span>
            <input name="code" required maxLength={16} placeholder="sarah" defaultValue={initial?.code} autoComplete="off" spellCheck={false} className={`${input} w-40 lowercase`} />
          </label>
          <label className="flex flex-col gap-xs">
            <span className="text-label-md font-semibold text-on-surface-variant">School</span>
            <input name="school" maxLength={80} defaultValue={initial?.school} className={`${input} w-56`} />
          </label>
          <label className="flex flex-col gap-xs">
            <span className="text-label-md font-semibold text-on-surface-variant">Country</span>
            <input name="country" maxLength={60} defaultValue={initial?.country} className={`${input} w-40`} />
          </label>
          <label className="flex flex-col gap-xs">
            <span className="text-label-md font-semibold text-on-surface-variant">Note (only you see it)</span>
            <input name="note" maxLength={300} defaultValue={initial?.note} className={`${input} w-56`} />
          </label>
          <button type="submit" disabled={pending} className="rounded-lg bg-primary text-on-primary px-md py-sm text-label-md font-semibold hover:opacity-90 disabled:opacity-60 cursor-pointer">
            {pending ? "Adding…" : "Make ambassador"}
          </button>
        </form>
      )}
      {message && <p role="status" className={`text-label-md ${message.ok ? "text-primary" : "text-error"}`}>{message.text}</p>}
    </div>
  );
}

/** Row actions: confirm after the trial, edit school/country/note, renew Pro, letter sent, end. */
export function AmbassadorActions({
  userId,
  name,
  ended,
  confirmed,
  letterSent,
  school,
  country,
  note,
}: {
  userId: string;
  name: string;
  ended: boolean;
  confirmed: boolean;
  letterSent: boolean;
  school: string | null;
  country: string | null;
  note: string | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ success: boolean; error?: string }>) => {
    setError(null);
    start(async () => {
      const r = await fn();
      if (!r.success) return setError(r.error ?? "Failed");
      router.refresh();
    });
  };
  const btn = "text-label-md font-semibold text-primary hover:underline cursor-pointer disabled:opacity-50";

  if (ended) return <span className="text-label-sm text-on-surface-variant">Ended</span>;
  return (
    <div className="flex flex-col gap-xs items-start">
      <div className="flex flex-wrap gap-sm">
        {confirmed ? (
          <button type="button" disabled={pending} className={btn} onClick={() => run(() => renewAmbassadorPro(userId))}>
            +1 year Pro
          </button>
        ) : (
          <button
            type="button"
            disabled={pending}
            className="rounded-lg bg-primary text-on-primary px-sm py-0.5 text-label-md font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
            onClick={() => {
              if (confirm(`Confirm ${name} as an ambassador? They get a year of Pro and a notification.`)) run(() => confirmAmbassador(userId));
            }}
          >
            Confirm for the year
          </button>
        )}
        <button type="button" disabled={pending} className={btn} onClick={() => run(() => markLetterSent(userId, !letterSent))}>
          {letterSent ? "Letter not sent" : "Letter sent"}
        </button>
        <button
          type="button"
          disabled={pending}
          className="text-label-md font-semibold text-error hover:underline cursor-pointer disabled:opacity-50"
          onClick={() => {
            if (confirm(`End ${name} as an ambassador? Their badge and code stop now and their ambassador Pro ends now.`)) run(() => endAmbassador(userId));
          }}
        >
          End
        </button>
      </div>
      <details>
        <summary className="text-label-md font-semibold text-on-surface-variant cursor-pointer">Edit</summary>
        <form
          action={(fd) => run(() => updateAmbassador(userId, { school: String(fd.get("school") ?? ""), country: String(fd.get("country") ?? ""), note: String(fd.get("note") ?? "") }))}
          className="mt-xs flex flex-col gap-xs"
        >
          <input name="school" defaultValue={school ?? ""} placeholder="School" maxLength={80} className={`${input} py-xs`} aria-label="School" />
          <input name="country" defaultValue={country ?? ""} placeholder="Country" maxLength={60} className={`${input} py-xs`} aria-label="Country" />
          <input name="note" defaultValue={note ?? ""} placeholder="Note" maxLength={300} className={`${input} py-xs`} aria-label="Note" />
          <button type="submit" disabled={pending} className={`${btn} self-start`}>
            Save
          </button>
        </form>
      </details>
      {error && <p role="alert" className="text-label-sm text-error">{error}</p>}
    </div>
  );
}

/** Admin → Ambassadors → Applications: make them an ambassador (form filled in) or decline. */
export function ApplicationActions({
  id,
  initial,
}: {
  id: string;
  initial: { user: ProUserHit; school: string; country: string; code: string; note: string };
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function decline() {
    if (!confirm(`Decline ${initial.user.displayName}'s application? They get a kind notification.`)) return;
    start(async () => {
      const res = await declineApplication(id);
      if (!res.success) return setError(res.error);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-sm">
      <div className="flex flex-wrap gap-sm">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="rounded-lg bg-primary text-on-primary px-md py-xs text-label-md font-semibold hover:opacity-90 cursor-pointer"
        >
          {open ? "Close" : "Make ambassador…"}
        </button>
        <button
          type="button"
          onClick={decline}
          disabled={pending}
          className="rounded-lg border border-outline-variant px-md py-xs text-label-md font-semibold text-on-surface hover:border-error hover:text-error disabled:opacity-60 cursor-pointer"
        >
          {pending ? "Declining…" : "Decline"}
        </button>
      </div>
      {open && <AddAmbassador initial={initial} />}
      {error && <p className="text-label-md text-error">{error}</p>}
    </div>
  );
}
