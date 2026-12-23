"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cleanName, isFullName } from "@/lib/name";

export async function setPassword(formData: FormData) {
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const name = cleanName(formData.get("full_name"));
  if (!isFullName(name)) redirect("/auth/set-password?error=name");
  if (password.length < 10) redirect("/auth/set-password?error=short");
  if (password !== confirm) redirect("/auth/set-password?error=match");
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login?error=link");
  const { error } = await supabase.auth.updateUser({ password, data: { full_name: name } });
  if (error) redirect("/auth/set-password?error=failed");
  await supabase.from("profiles").update({ full_name: name }).eq("id", data.claims.sub);
  redirect("/");
}
