"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function setPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  if (password.length < 10) redirect("/auth/set-password?error=short");
  if (password !== confirm) redirect("/auth/set-password?error=match");
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login?error=link");
  const name = String(formData.get("full_name") ?? "").trim().slice(0, 80);
  const { error } = await supabase.auth.updateUser({ password, data: name ? { full_name: name } : undefined });
  if (error) redirect("/auth/set-password?error=failed");
  if (name) await supabase.from("profiles").update({ full_name: name }).eq("id", data.claims.sub);
  redirect("/");
}
