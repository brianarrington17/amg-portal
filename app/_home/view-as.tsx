"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

type Props = { current: string; stores: { id: string; label: string }[]; admin: boolean };

/** Shown only to people with several stores: whose page this is, a quick switch, and the way back. */
export function ViewAs({ current, stores, admin }: Props) {
  const router = useRouter();
  return (
    <div className="view-as" role="region" aria-label="Store view">
      <div className="wrap">
        <label>
          {admin ? "Viewing as the manager of" : "Viewing"}
          <select value={current} onChange={(e) => router.push(`/stores?store=${e.target.value}`)}>
            {stores.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </label>
        <Link className="goto quiet" href="/stores">Back to {admin ? "Store Checklists" : "all stores"}</Link>
        {admin && <span>Anything you check off or answer here is saved under your name.</span>}
      </div>
    </div>
  );
}
