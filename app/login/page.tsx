import { signIn, sendReset } from "./actions";
import { LinkHandler } from "./link-handler";

const ERRORS: Record<string, string> = {
  missing: "Enter your email and password.",
  "missing-email": "Enter your email, then click Forgot password.",
  invalid: "That email and password don't match an active login.",
  link: "That link has expired or was already used. Ask for a new one.",
  inactive: "This login has been turned off. Contact the Support Center.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const error = typeof sp.error === "string" ? ERRORS[sp.error] : undefined;
  return (
    <main className="auth">
      <img className="logo" src="/brand/amg-logo.png" alt="AMG, Arrington Management Group, LLC" width={320} height={132} />
      <div className="auth-band" aria-hidden="true" />
      <h1>AMG Portal</h1>
      <p className="sub">Sign in with your own login</p>
      <LinkHandler />
      <form className="card stack-form">
        <label>Email<input name="email" type="email" autoComplete="email" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" /></label>
        {error && <p className="msg bad" role="alert">{error}</p>}
        {typeof sp.why === "string" && <p className="note">Details: {sp.why} · server: {supabaseHost()}</p>}
        {sp.sent && <p className="msg good" role="status">If that email has a login, a reset link is on its way.</p>}
        <button formAction={signIn}>Sign in</button>
        <button formAction={sendReset} className="ghost" formNoValidate>Forgot password</button>
      </form>
      <p className="note">New managers get an email invite from the Support Center. There is no public sign-up.</p>
    </main>
  );
}

function supabaseHost() {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").host.split(".")[0] + " / key " + (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "missing").slice(0, 18) + "…";
  } catch {
    return "URL setting missing or invalid";
  }
}
