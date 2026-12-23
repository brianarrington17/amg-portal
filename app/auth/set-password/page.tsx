import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { NAME_PATTERN } from "@/lib/name";
import { setPassword } from "./actions";

const ERRORS: Record<string, string> = {
  name: "Enter your first and last name.",
  short: "Use at least 10 characters.",
  match: "The two passwords don't match.",
  failed: "Couldn't save the password. Try again or ask for a new link.",
};

export default async function SetPasswordPage({ searchParams }: PageProps<"/auth/set-password">) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login?error=link");
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? ERRORS[sp.error] : undefined;
  const { data: me } = await supabase.from("profiles").select("full_name").eq("id", data.claims.sub).maybeSingle();
  return (
    <main className="auth">
      <img className="logo" src="/brand/amg-logo.png" alt="AMG, Arrington Management Group, LLC" width={320} height={132} />
      <div className="auth-band" aria-hidden="true" />
      <h1>Set your password</h1>
      <p className="sub">{String(data.claims.email ?? "")}</p>
      <form action={setPassword} className="card stack-form">
        <label>First and last name<input name="full_name" defaultValue={me?.full_name ?? ""} autoComplete="name" maxLength={80} pattern={NAME_PATTERN} title="First and last name" required /></label>
        <label>New password<input name="password" type="password" autoComplete="new-password" minLength={10} required /></label>
        <label>Confirm password<input name="confirm" type="password" autoComplete="new-password" minLength={10} required /></label>
        {error && <p className="msg bad" role="alert">{error}</p>}
        <button>Save and continue</button>
      </form>
    </main>
  );
}
