"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const sb = await supabaseServer();
  const { error } = await sb.auth.signInWithPassword({
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  });
  if (error) redirect("/login?error=" + encodeURIComponent("That email and password did not match."));
  redirect("/projects");
}

export async function signOut() {
  const sb = await supabaseServer();
  await sb.auth.signOut();
  redirect("/login");
}

/** The site's own address, taken from the request (works on every Vercel domain). */
async function siteOrigin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * Sends a password-reset email. The reply is the same whether or not the address has an
 * account, so the form can't be used to find out who is signed up.
 */
export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) redirect("/login/forgot?error=" + encodeURIComponent("Enter your email."));
  const sb = await supabaseServer();
  const { error } = await sb.auth.resetPasswordForEmail(email, {
    redirectTo: `${await siteOrigin()}/login/reset/callback`,
  });
  if (error && /rate|too many|seconds/i.test(error.message)) {
    redirect("/login/forgot?error=" + encodeURIComponent("Too many reset emails were asked for. Wait a while and try again."));
  }
  redirect(
    "/login/forgot?notice=" +
      encodeURIComponent("If that email has a STUDIO account, a reset link is on its way. Open it in this same browser."),
  );
}

/** Sets the new password for the person signed in by the reset link. */
export async function setNewPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 8) redirect("/login/reset?error=" + encodeURIComponent("Use at least 8 characters."));
  if (password !== confirm) redirect("/login/reset?error=" + encodeURIComponent("The two passwords don't match."));
  const sb = await supabaseServer();
  const {
    data: { user },
  } = await sb.auth.getUser();
  if (!user) {
    redirect("/login/forgot?error=" + encodeURIComponent("That reset link has expired. Ask for a new one."));
  }
  const { error } = await sb.auth.updateUser({ password });
  if (error) {
    const msg = /different from the old/i.test(error.message)
      ? "Choose a password different from your old one."
      : "The password couldn't be saved. Try a longer one.";
    redirect("/login/reset?error=" + encodeURIComponent(msg));
  }
  redirect("/projects?notice=" + encodeURIComponent("Your new password is saved."));
}
