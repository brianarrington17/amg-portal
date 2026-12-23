import "server-only";
import type { Store } from "@/lib/data";
import { etDay, todayET } from "@/lib/format";

/**
 * Customer feedback, read live from Asana and answered back into it. Asana stays the only record:
 * nothing is copied into Supabase, so the two can't disagree.
 * Needs ASANA_TOKEN (an Asana personal access token) in the server's environment. Never send it to the browser.
 */

const API = "https://app.asana.com/api/1.0";
/** The company-wide "Customer Feedback" project. */
const FEEDBACK_PROJECT = "1203009234737702";
/** Each store's own Asana project, and its Customer Feedback section. Some feedback is only filed there. */
const STORE_ASANA: Record<string, { project: string; section: string }> = {
  dq17490: { project: "1203074689211618", section: "1203074689211622" },
  dq17599: { project: "1203074689211802", section: "1203074689211804" },
  dq18968: { project: "1203040423464988", section: "1203040423464990" },
  dq19324: { project: "1203040423464977", section: "1203040423464979" },
  boj516: { project: "1203074689211786", section: "1203074689211792" },
  boj649: { project: "1203040423464943", section: "1203040423464945" },
  boj1031: { project: "1203009234737728", section: "1203009234737742" },
  aei: { project: "1203074689211796", section: "1203074689211798" },
};

type Task = {
  gid: string; name: string; notes: string; html_notes?: string; completed: boolean; created_at: string; permalink_url: string;
  assignee: { name: string } | null;
  memberships: { project: { gid: string } | null; section: { gid: string } | null }[];
};
type Story = { gid: string; resource_subtype: string; text: string; html_text?: string; created_at: string; created_by: { name: string } | null };

export type Feedback = {
  id: string;
  title: string;
  details: string;
  phone: string | null;
  assignee: string | null;
  received: string;
  daysOpen: number;
  closed: boolean;
  url: string;
  comments: { id: string; by: string; date: string; text: string }[];
};
export type FeedbackResult = {
  status: "ready" | "off" | "error";
  byStore: Map<string, Feedback[]>;
  /** Open feedback that names no store, so no manager can see it here. */
  unmatched: number;
};

async function asana<T>(path: string, init?: { method: "POST" | "PUT"; data: object }): Promise<T> {
  const res = await fetch(API + path, {
    method: init?.method ?? "GET",
    headers: { Authorization: `Bearer ${process.env.ASANA_TOKEN}`, Accept: "application/json", ...(init && { "Content-Type": "application/json" }) },
    body: init && JSON.stringify({ data: init.data }),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Asana answered ${res.status} to ${init?.method ?? "GET"} ${path.split("?")[0]}`);
  return ((await res.json()) as { data: T }).data;
}

const TASK_FIELDS = "name,notes,html_notes,completed,created_at,permalink_url,assignee.name,memberships.project.gid,memberships.section.gid";
const comments = async (id: string) =>
  (await asana<Story[]>(`/tasks/${id}/stories?limit=100&opt_fields=resource_subtype,text,html_text,created_at,created_by.name`)).filter((s) => s.resource_subtype === "comment_added" && s.text?.trim());

const ENTITY: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'" };
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|#39|apos);/g, (_, e: string) => ENTITY[e]);

/**
 * Asana's plain text turns "@Jane Smith" (and links to other tasks) into a bare web address.
 * Its rich text still has the name on each link, so put the names back.
 */
function withNames(text: string, html = ""): string {
  const names = new Map<string, string>();
  for (const [, attrs, label] of html.matchAll(/<a\s([^>]*\bdata-asana-gid=[^>]*)>([^<]*)<\/a>/g)) {
    const url = attrs.match(/\bhref="([^"]*)"/)?.[1];
    if (url && label.trim()) names.set(decode(url), decode(label.trim()));
  }
  // Longest address first, so one that starts with another is not cut short.
  return [...names].sort((a, b) => b[0].length - a[0].length).reduce((t, [url, name]) => t.replaceAll(url, () => name), text).trim();
}

/** The stores a task belongs to: by its Asana project, or else by how its name starts ("BOJ#649/..."). */
function storesOf(task: Task): string[] {
  const filed = Object.keys(STORE_ASANA).filter((id) => task.memberships.some((m) => m.project?.gid === STORE_ASANA[id].project));
  if (filed.length) return filed;
  const m = task.name.match(/^\s*(?:(dq|boj)[a-z' ]*#?\s*(\d+)|(aei))/i);
  const id = m ? (m[3] ? "aei" : `${m[1]}${m[2]}`.toLowerCase()) : "";
  return id in STORE_ASANA ? [id] : [];
}
const isFeedback = (task: Task) =>
  task.memberships.some((m) => m.project?.gid === FEEDBACK_PROJECT || Object.values(STORE_ASANA).some((s) => s.section === m.section?.gid));

const PHONE = /\(?\b(\d{3})\)?[-. ]?(\d{3})[-. ]?(\d{4})\b/;

/** Open feedback for these stores, plus what was closed in the last day so a manager sees it went through. */
export async function loadFeedback(stores: Store[]): Promise<FeedbackResult> {
  const byStore = new Map<string, Feedback[]>(stores.map((s) => [s.id, []]));
  if (!process.env.ASANA_TOKEN) return { status: "off", byStore, unmatched: 0 };
  try {
    const query = `/tasks?limit=100&completed_since=${new Date(Date.now() - 864e5).toISOString()}&opt_fields=${TASK_FIELDS}`;
    const lists = await Promise.all([
      asana<Task[]>(`/projects/${FEEDBACK_PROJECT}${query}`),
      ...stores.filter((s) => STORE_ASANA[s.id]).map((s) => asana<Task[]>(`/sections/${STORE_ASANA[s.id].section}${query}`)),
    ]);
    const tasks = [...new Map(lists.flat().filter((t) => t.name.trim()).map((t) => [t.gid, t])).values()];
    const mine = tasks.map((task) => ({ task, ids: storesOf(task).filter((id) => byStore.has(id)) })).filter((t) => t.ids.length);
    const today = todayET();
    const loaded = await Promise.all(mine.map(async ({ task, ids }) => ({ task, ids, notes: await comments(task.gid) })));
    for (const { task, ids, notes } of loaded.sort((a, b) => a.task.created_at.localeCompare(b.task.created_at))) {
      const received = etDay(task.created_at);
      const phone = (task.name.match(PHONE) ?? task.notes.match(PHONE))?.slice(1).join("-") ?? null;
      const item: Feedback = {
        id: task.gid, title: task.name.replace(/^\s*(?:dq|boj)[a-z' ]*#?\s*\d+\s*[/:-]*\s*(?:customer feedback\s*[-:]*\s*)?/i, "").trim() || task.name, details: withNames(task.notes, task.html_notes), phone,
        assignee: task.assignee?.name ?? null, received, daysOpen: Math.round((Date.parse(today) - Date.parse(received)) / 864e5), closed: task.completed,
        url: task.permalink_url,
        comments: notes.map((s) => ({ id: s.gid, by: s.created_by?.name ?? "Asana", date: etDay(s.created_at), text: withNames(s.text, s.html_text) })),
      };
      for (const id of ids) byStore.get(id)!.push(item);
    }
    return { status: "ready", byStore, unmatched: tasks.filter((t) => !t.completed && !storesOf(t).length).length };
  } catch (e) {
    console.error("Customer feedback could not be loaded:", e);
    return { status: "error", byStore, unmatched: 0 };
  }
}

export type SendResult = "sent" | "closed" | "already_closed" | "not_yours" | "not_closed" | "failed";

/** Posts a manager's response on the Asana task as a comment and, if asked, completes the task. */
export async function sendResponse(store: Store, id: string, from: string, note: string, close: boolean): Promise<SendResult> {
  if (!process.env.ASANA_TOKEN || !/^\d{1,20}$/.test(id)) return "failed";
  try {
    // Read the task again: its store decides who may answer it, not what the browser sent.
    const task = await asana<Task>(`/tasks/${id}?opt_fields=${TASK_FIELDS}`);
    if (!isFeedback(task) || !storesOf(task).includes(store.id)) return "not_yours";
    if (task.completed) return "already_closed";
    const text = `${from}, from the AMG Portal:\n\n${note}`;
    // A second press, or a retry after the close step failed, must not post the same words twice.
    if (!(await comments(id)).some((s) => s.text.trim() === text)) await asana(`/tasks/${id}/stories`, { method: "POST", data: { text } });
  } catch (e) {
    console.error("Customer feedback response was not sent:", e);
    return "failed";
  }
  if (!close) return "sent";
  try {
    await asana(`/tasks/${id}`, { method: "PUT", data: { completed: true } });
    return "closed";
  } catch (e) {
    console.error("Customer feedback task was not closed:", e);
    return "not_closed";
  }
}
