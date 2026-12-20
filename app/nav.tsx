import Link from "next/link";
import { ROLE_LABEL } from "@/lib/data";
import type { Me } from "@/lib/session";

export function Nav({ me, active }: { me: Me; active: "board" | "entry" }) {
  return (
    <header className="top">
      <div className="wrap bar">
        <Link href="/" className="brand" aria-label="AMG Portal home">
          <span className="logo-plate"><img src="/brand/amg-logo.png" alt="AMG" width={320} height={132} /></span>
          <span>Portal</span>
        </Link>
        <nav>
          <Link href="/" aria-current={active === "board" ? "page" : undefined}>Drive-thru board</Link>
          <Link href="/entry" aria-current={active === "entry" ? "page" : undefined}>Log a day</Link>
        </nav>
        <form action="/auth/signout" method="post" className="who">
          <span>{me.full_name || me.email} · {ROLE_LABEL[me.role]}</span>
          <button className="link">Sign out</button>
        </form>
      </div>
    </header>
  );
}
