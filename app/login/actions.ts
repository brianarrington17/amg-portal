"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) redirect("/login?error=missing");
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) redirect("/login?error=invalid");
  redirect("/");
}

export async function sendReset(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) redirect("/login?error=missing-email");
  const supabase = await createClient();
  // The reset email's link is set in Supabase's "Reset Password" template (see README).
  await supabase.auth.resetPasswordForEmail(email);
  // Same message whether or not the email exists, so the form can't be used to look people up.
  redirect("/login?sent=1");
}
