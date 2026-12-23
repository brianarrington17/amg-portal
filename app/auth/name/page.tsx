import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { NAME_PATTERN } from "@/lib/name";

const ERRORS: Record<string, string> = {
  name: "Enter your first and last name.",
  failed: "Couldn't save your name. Try again, and if it keeps happening, tell Brian.",
};

/** Anyone signed in without a full name on file lands here once, then goes on to the portal. */
export default async function NamePage({ searchParams }: PageProps<"/auth/name">) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? ERRORS[sp.error] : undefined;
  const { data: me } = await supabase.from("profiles").select("full_name").eq("id", data.claims.sub).maybeSingle();
  return (
    <main className="auth">
      <img className="logo" src="/brand/amg-logo.png" alt="AMG, Arrington Management Group, LLC" width={320} height={132} />
      <div className="auth-band" aria-hidden="true" />
      <h1>What&apos;s your name?</h1>
      <p className="sub">This is how you&apos;ll show in the portal. You still sign in with your email.</p>
      <form action="/auth/name/save" method="post" className="card stack-form">
        <label>First and last name<input name="full_name" defaultValue={me?.full_name ?? ""} autoComplete="name" maxLength={80} pattern={NAME_PATTERN} title="First and last name" required /></label>
        {error && <p className="msg bad" role="alert">{error}</p>}
        <button>Save and continue</button>
      </form>
    </main>
  );
}
