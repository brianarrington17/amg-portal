"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

type Item = { href: string; label: string; current: boolean };

/** Header dropdown: click to open, closes on outside click, Escape or picking an item. */
export function NavMenu({ label, items }: { label: string; items: Item[] }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => {
      const el = ref.current;
      if (!el?.open) return;
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !el.contains(e.target as Node)) el.open = false;
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  const active = items.some((i) => i.current);
  return (
    <details className={`menu${active ? " on" : ""}`} ref={ref}>
      <summary>{label}</summary>
      <div className="menu-list">
        {items.map((i) => (
          <Link key={i.href} href={i.href} aria-current={i.current ? "page" : undefined} onClick={() => ref.current && (ref.current.open = false)}>
            {i.label}
          </Link>
        ))}
      </div>
    </details>
  );
}
