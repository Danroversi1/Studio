import Link from "next/link";
import { Flash } from "@/components/flash";
import { Wordmark } from "@/components/icons";
import { SubmitButton } from "@/components/ui";
import { supabaseServer } from "@/lib/supabase/server";
import { setNewPassword } from "../actions";

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-6">
      <div>
        <h1><Wordmark size="lg" /></h1>
        <p className="eyebrow mt-4">Choose a new password</p>
      </div>
      {user ? (
        <>
          <Flash error={error} />
          <form action={setNewPassword} className="panel corner-marks flex flex-col gap-4 px-6 pt-12 pb-6">
            <p className="help">For {user.email}</p>
            <div>
              <label className="label" htmlFor="password">New password</label>
              <input className="field" id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
            </div>
            <div>
              <label className="label" htmlFor="confirm">Type it again</label>
              <input className="field" id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
            </div>
            <SubmitButton variant="primary" pendingText="Saving…">Save new password</SubmitButton>
          </form>
        </>
      ) : (
        <>
          <Flash error="Open the link from your reset email to choose a new password." />
          <p className="help">
            <Link href="/login/forgot" className="underline">Email me a reset link</Link>
          </p>
        </>
      )}
    </main>
  );
}
