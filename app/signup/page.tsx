// app/signup/page.tsx
"use client";
import { use, useEffect, useState, FormEvent } from "react";
import { createClient } from "@/app/lib/supabase/client";
import { signUp } from "../auth/actions";
import { Eye } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Spinner } from "@/components/spinner";
import { isSafeNext } from "@/app/lib/isSafeNext";
import { GoogleButton, OrEmail } from "@/components/auth/GoogleButton";

export default function SignupPage({ searchParams }: { searchParams: Promise<{ next?: string; invited?: string; i?: string; amb?: string; code_error?: string }> }) {
  // Where to go after signing up (a shared code link keeps its code this way).
  const params = use(searchParams);
  const next = isSafeNext(params.next);
  // Came through a friend's invite link (/invite/<code>).
  const invited = params.invited === "1";
  // From an ambassador's link (/a/<code>). No name in the URL: anyone could write one.
  const ambassador = params.amb === "1";
  // A friend's invite code: filled in from their link (?i=), or typed in.
  const [inviteCode, setInviteCode] = useState(params.i?.slice(0, 40) ?? "");
  const [showCode, setShowCode] = useState(!!params.i);
  const [error, setError] = useState<string | null>(null);
  // Back from "Continue with Google" with a code that doesn't exist (signInWithGoogle).
  const [codeError, setCodeError] = useState(params.code_error === "1");
  const [loading, setLoading] = useState(false);
  const [type, setType] = useState("password");
  // A Deadline guest signing up keeps their games: say so, and start from their guest name.
  const [guestName, setGuestName] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    createClient().auth.getSession().then(({ data: { session } }) => {
      if (!cancelled && session?.user.is_anonymous) setGuestName(String(session.user.user_metadata?.display_name ?? ""));
    });
    return () => { cancelled = true; };
  }, []);
  const [icon, setIcon] = useState(false);
  const handleToggle = () => {
    if (type === "password") {
      setIcon(false);
      setType("text");
    } else {
      setIcon(true);
      setType("password");
    }
  };

  async function handleSubmit(formData: FormData) {
    setError(null);

    const password = formData.get("password") as string;
    const confirm = formData.get("confirm_password") as string;
    if (password !== confirm) {
      setError("Passwords don't match");
      return;
    }

    setLoading(true);
    const result = await signUp(formData);
    if (result && !result.success) {
      setError(result.error);
      setLoading(false);
    }
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    handleSubmit(new FormData(e.currentTarget));
  }

  return (
    <div className="py-20 px-md bg-surface-container h-full flex flex-col gap-margin items-center">
      <div className="w-full max-w-140 flex flex-col gap-gutter bg-surface-container-lowest p-margin rounded-xl border-1 border-outline-variant">
        <Logo size="lg" prefix="Join " />
        <h1 className="sr-only">Sign up for DiplomaHub</h1>
        {ambassador && guestName === null && (
          <p className="rounded-lg bg-primary/10 px-md py-sm text-body-md text-on-surface">
            A DiplomaHub ambassador invited you. Sign up with their code below and you get an extra IA, EE or TOK review.
          </p>
        )}
        {invited && !ambassador && guestName === null && (
          <p className="rounded-lg bg-primary/10 px-md py-sm text-body-md text-on-surface">
            A friend invited you. Sign up and your first IA, EE or TOK review is free.
          </p>
        )}
        {guestName !== null && (
          <p className="rounded-lg bg-primary/10 px-md py-sm text-body-md text-on-surface">
            You&apos;ve been playing Deadline as a guest. Sign up here and your games and wins come with you.
          </p>
        )}

        {showCode ? (
          <div>
            <label htmlFor="invite_code" className="block text-body-lg font-bold mb-1">
              Invite or ambassador code <span className="font-normal text-on-surface-variant">(optional)</span>
            </label>
            <input
              id="invite_code"
              value={inviteCode}
              onChange={(e) => {
                setInviteCode(e.target.value);
                setCodeError(false);
              }}
              aria-invalid={codeError || undefined}
              aria-describedby={codeError ? "invite_code_error" : undefined}
              maxLength={40}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              placeholder="e.g. K7QM2XPA or SARAH"
              className="w-full border rounded-lg px-3 py-2 uppercase tracking-wider"
            />
            {codeError && (
              <p id="invite_code_error" role="alert" className="mt-1 text-label-md text-error">
                That code doesn&apos;t exist. Check it with whoever gave it to you, or leave it empty.
              </p>
            )}
            <p className="mt-1 text-label-md text-on-surface-variant">A friend&apos;s code gets them a free coursework review; an ambassador&apos;s code gets you an extra one.</p>
          </div>
        ) : (
          <button type="button" onClick={() => setShowCode(true)} className="self-start text-label-md text-primary hover:underline cursor-pointer">
            Got an invite or ambassador code?
          </button>
        )}

        {/* Google makes a new account, so a Deadline guest (whose games carry over by email sign-up) doesn't get it. */}
        {guestName === null && (
          <>
            <GoogleButton next={next} inviteCode={inviteCode.trim() || undefined} />
            <OrEmail />
          </>
        )}

        <form onSubmit={onSubmit} className="space-y-4">
          {next && <input type="hidden" name="next" value={next} />}
          <input type="hidden" name="invite_code" value={inviteCode} />
          <div>
            <label className="block text-body-lg font-bold mb-1">
              Display name
            </label>
            <input
              key={guestName ?? "new"}
              name="display_name"
              required
              defaultValue={guestName ?? undefined}
              className="w-full border rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-body-lg font-bold mb-1">Email</label>
            <input
              name="email"
              type="email"
              required
              className="w-full border rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-body-lg font-bold mb-1">
              Password
            </label>
            <div className="flex flex-row gap-sm">
              <input
                name="password"
                type={type}
                required
                minLength={6}
                className="flex-1 min-w-0 border rounded-lg px-3 py-2"
              />
              <button type="button" onClick={handleToggle}>
                <Eye
                  className={`cursor-pointer ${icon ? "" : "text-primary"}`}
                />
              </button>
            </div>
          </div>
          <div>
            <label className="block text-body-lg font-bold mb-1">
              Confirm password
            </label>
            <input
              name="confirm_password"
              type={type}
              required
              minLength={6}
              className="w-full border rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block text-body-lg font-bold mb-1">
              I am a...
            </label>
            <select
              name="ib_year"
              required
              className="w-full border rounded-lg px-3 py-2"
            >
              <option value="">Select one</option>
              <option value="MYP">MYP student</option>
              <option value="Pre-IB">Pre-IB</option>
              <option value="DP1">DP1</option>
              <option value="DP2">DP2</option>
              <option value="Alumni">Alumni</option>
              <option value="Educator">Educator</option>
            </select>
          </div>

          {error && <p className="text-sm text-error">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2 rounded-lg bg-primary cursor-pointer text-on-primary font-medium hover:bg-primary/90 disabled:opacity-50 inline-flex items-center justify-center gap-sm"
          >
            {loading && <Spinner size={16} />}
            {loading ? "Creating account..." : "Sign up"}
          </button>
        </form>

        <p className="text-sm text-center text-on-surface-variant">
          Already have an account?{" "}
          <a href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="text-primary hover:underline">
            Log in
          </a>
        </p>
      </div>
    </div>
  );
}
