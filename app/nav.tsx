import Link from "next/link";
import { ROLE_LABEL } from "@/lib/data";
import type { Me } from "@/lib/session";
import { NavMenu } from "./nav-menu";

export type Page = "home" | "stores" | "board" | "scoreboard" | "daypart" | "sales" | "cash" | "entry";

export function Nav({ me, active }: { me: Me; active: Page }) {
  // Only the company has a separate home (the scorecard). For everyone else the store pages are home.
  const company = me.role === "company_admin";
  return (
    <header className="top">
      <div className="wrap bar">
        <Link href="/" className="brand" aria-label="AMG Portal home">
          <span className="logo-plate"><img src="/brand/amg-logo.png" alt="AMG" width={320} height={132} /></span>
          <span>Portal</span>
        </Link>
        <nav>
          <Link href="/" aria-current={active === "home" || (active === "stores" && !company) ? "page" : undefined}>Home</Link>
          {company && <Link href="/stores" aria-current={active === "stores" ? "page" : undefined}>Store Checklists</Link>}
          <NavMenu
            label="Drive-Thru"
            items={[
              { href: "/scoreboard", label: "D/T Scorecard", current: active === "scoreboard" },
              { href: "/drive-thru", label: "D/T Day Data", current: active === "board" },
              { href: "/daypart", label: "D/T Daypart Data", current: active === "daypart" },
            ]}
          />
          <NavMenu
            label="Sales"
            items={[{ href: "/sales", label: "Daily Net Sales", current: active === "sales" }]}
          />
          <Link href="/cash" aria-current={active === "cash" ? "page" : undefined}>Cash</Link>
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
