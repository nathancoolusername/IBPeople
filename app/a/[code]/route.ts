import { NextResponse } from "next/server";
import { resolveOrigin } from "@/app/lib/resolveOrigin";
import { getCurrentUserId } from "@/app/lib/get-current-user";
import { INVITE_COOKIE, INVITE_COOKIE_MAX_AGE } from "@/lib/review/free";
import { ambassadorForCode, parseAmbassadorCode } from "@/lib/ambassadors";

// /a/<code>: an ambassador's link. Remembers the code for 30 days in the same
// cookie as friends' invite links, then:
//   · signed out → sign-up (the code also rides in the URL and fills the
//     code box, so it survives a switch of browser), then /review, where the
//     extra review is waiting. Credited when the account is made.
//   · signed in → /pro. Credited when they sign up for Pro
//     (startSetupAction copies the code into the SetupIntent).
export async function GET(request: Request, ctx: { params: Promise<{ code: string }> }) {
  const origin = resolveOrigin(request.headers);
  const code = parseAmbassadorCode(decodeURIComponent((await ctx.params).code));
  const signedIn = !!(await getCurrentUserId());
  if (!code || !(await ambassadorForCode(code))) return NextResponse.redirect(`${origin}${signedIn ? "/pro" : "/signup"}`);

  const res = NextResponse.redirect(
    signedIn ? `${origin}/pro?ref=ambassador#plans` : `${origin}/signup?next=${encodeURIComponent("/review")}&amb=1&i=${code}`,
  );
  res.cookies.set(INVITE_COOKIE, code, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https://"),
    maxAge: INVITE_COOKIE_MAX_AGE,
    path: "/",
  });
  return res;
}
