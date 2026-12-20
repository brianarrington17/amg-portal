"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/**
 * Supabase's default invite and reset emails send people back with the login
 * in the address after "#" (which the server never sees). This finishes the
 * sign-in in the browser, then sends them to set their password.
 */
export function LinkHandler() {
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("error_code") || hash.get("error")) {
      history.replaceState(null, "", "/login?error=link");
      setMsg("That link has expired or was already used. Ask for a new invite, or use Forgot password.");
      return;
    }
    const access_token = hash.get("access_token");
    const refresh_token = hash.get("refresh_token");
    if (!access_token || !refresh_token) return;
    setMsg("Signing you in…");
    const type = hash.get("type");
    history.replaceState(null, "", window.location.pathname);
    createClient()
      .auth.setSession({ access_token, refresh_token })
      .then(({ error }) => {
        if (error) return setMsg("That link has expired or was already used. Ask for a new one.");
        window.location.replace(type === "invite" || type === "recovery" || type === "signup" ? "/auth/set-password" : "/");
      });
  }, []);

  return msg ? <p className="msg miss" role="status">{msg}</p> : null;
}
