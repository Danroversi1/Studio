import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";

/**
 * The reset email lands here. Supabase sends either a one-time code (PKCE, the default for
 * this server-side client) or a token hash (if the email template is customised); both are
 * exchanged for a short session, then the person chooses a new password on /login/reset.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const sb = await supabaseServer();

  let ok = false;
  if (code) {
    ok = !(await sb.auth.exchangeCodeForSession(code)).error;
  } else if (tokenHash) {
    ok = !(await sb.auth.verifyOtp({ type: "recovery", token_hash: tokenHash })).error;
  }

  const dest = url.clone();
  dest.search = "";
  if (ok) {
    dest.pathname = "/login/reset";
  } else {
    dest.pathname = "/login/forgot";
    dest.searchParams.set(
      "error",
      "That reset link didn't work. It may have expired or been opened in a different browser. Ask for a new one here.",
    );
  }
  return NextResponse.redirect(dest);
}
