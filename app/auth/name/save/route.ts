import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { cleanName, isFullName } from "@/lib/name";

// A plain form post, so the browser loads the portal fresh. With a server action it could
// remember that "/" had sent this person to the name page and bounce them straight back.
export async function POST(request: NextRequest) {
  const to = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path } });
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return to("/login");
  const name = cleanName((await request.formData()).get("full_name"));
  if (!isFullName(name)) return to("/auth/name?error=name");
  const { data: saved, error } = await supabase.from("profiles").update({ full_name: name }).eq("id", data.claims.sub).select("id");
  return to(error || !saved?.length ? "/auth/name?error=failed" : "/");
}
