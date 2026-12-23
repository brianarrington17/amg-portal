import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { Role, Store } from "@/lib/data";
import { isFullName } from "@/lib/name";

export type Me = { id: string; email: string; full_name: string | null; role: Role };

/** The signed-in person, their profile and the stores they can reach (RLS decides which). */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  const { data: me } = await supabase
    .from("profiles")
    .select("id,email,full_name,role,active")
    .eq("id", data.claims.sub)
    .maybeSingle();
  if (!me || !me.active) {
    await supabase.auth.signOut();
    redirect("/login?error=inactive");
  }
  if (!isFullName(me.full_name)) redirect("/auth/name");
  const { data: stores } = await supabase
    .from("stores")
    .select("id,name,brand,location,has_drive_thru")
    .eq("active", true)
    .order("brand")
    .order("id");
  return { supabase, me: me as Me, stores: (stores ?? []) as Store[] };
});
