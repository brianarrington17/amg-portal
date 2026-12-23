/** Everyone shows by first and last name across the portal, so one word is not enough. */
export const NAME_PATTERN = ".*\\S\\s+\\S.*";
export const cleanName = (v: unknown) => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
export const isFullName = (v: string | null | undefined) => cleanName(v).includes(" ");
