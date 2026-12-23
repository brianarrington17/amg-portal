"use client";

import { useEffect } from "react";
import { markDaypartOpened } from "../_home/actions";

/** Runs in the browser, so a page the site only loads ahead of time never counts as opened. */
export function Opened({ store }: { store: string }) {
  useEffect(() => {
    markDaypartOpened(store).catch(() => {});
  }, [store]);
  return null;
}
