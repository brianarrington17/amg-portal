"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) redirect("/login?error=missing");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    // Pass Supabase's own reason along so problems can be diagnosed from the page.
    const why = [error.code, error.status, error.message].filter(Boolean).join(" · ").slice(0, 160);
    redirect(`/login?error=invalid&why=${encodeURIComponent(why)}`);
  }
  redirect("/");
}

export async function sendReset(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) redirect("/login?error=missing-email");
  const supabase = await createClient();
  const h = await headers();
  const origin = h.get("origin") ?? `https://${h.get("host")}`;
  // The email link returns to /auth/confirm, which signs them in and opens Set password.
  await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/auth/confirm?next=/auth/set-password` });
  // Same message whether or not the email exists, so the form can't be used to look people up.
  redirect("/login?sent=1");
}
