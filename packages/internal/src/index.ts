import type { EvidenceInput } from "@day29/evidence";

/**
 * Collectors for our own 40 for 40 data. Each one is a pure function from raw input to evidence items,
 * so it can be tested with fake input and never needs the real data in the repo.
 * Raw inputs (exports, dumps) go in the gitignored `data/` folder at the repo root.
 */

/** Day 1 of 40 for 40. */
export const DAY_ONE = "2026-11-02";

export interface ShippedApp {
  day: number;
  name: string;
  /** Public link to the app or its repo. */
  link?: string;
}

/** Velocity evidence from the list of apps shipped so far. */
export function fromApps(apps: ShippedApp[], asOf: string): EvidenceInput[] {
  const days = daysBetween(DAY_ONE, asOf) + 1;
  return [
    {
      id: "internal:apps-shipped",
      side: "internal",
      source: "github",
      kind: "metric",
      title: "Apps shipped",
      value: apps.length,
      unit: "apps",
      date: asOf,
      tags: ["velocity"],
    },
    {
      id: "internal:apps-per-day",
      side: "internal",
      source: "github",
      kind: "metric",
      title: "Apps shipped per day",
      value: Math.round((apps.length / days) * 100) / 100,
      unit: "apps/day",
      date: asOf,
      tags: ["velocity"],
    },
  ];
}

/**
 * Message counts per day from a WhatsApp "Export chat" text file.
 * It keeps only dates and counts: names and message text never leave this function.
 * Handles both export styles: `[10/12/2026, 09:14:03] Name: hi` and `10/12/2026, 09:14 - Name: hi`.
 */
export function fromWhatsAppExport(text: string): EvidenceInput[] {
  const perDay = new Map<string, number>();
  const line = /^\[?(\d{1,2})\/(\d{1,2})\/(\d{2,4}),? \d{1,2}:\d{2}/;
  for (const raw of text.split(/\r?\n/)) {
    const match = line.exec(raw.replace(/^‎/, ""));
    if (!match) continue; // continuation of a multi-line message
    const [, d, m, y] = match as unknown as [string, string, string, string];
    const year = y.length === 2 ? `20${y}` : y;
    const date = `${year}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    perDay.set(date, (perDay.get(date) ?? 0) + 1);
  }
  return [...perDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({
      id: `internal:whatsapp-messages-${date}`,
      side: "internal",
      source: "whatsapp",
      kind: "metric",
      title: "Team chat messages",
      value: count,
      unit: "messages",
      date,
      tags: ["activity"],
    }));
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/** One problem from the site's public feed (`/api/problems`) or from its list of shipped days. Only the fields we read. */
export interface FeedIdea {
  id: string;
  owner?: string;
  submittedAt?: string;
  sponsors?: { name?: string; amount: number; group?: string }[];
  paid?: { at: string; amount: number }[];
}

/**
 * Evidence that people want this enough to pay: how many problems came in, how many got paid for,
 * how much was raised and whether anyone paid twice. Totals only. Names and the payer ids are used
 * to count people and never leave this function.
 */
export function fromProblems(ideas: FeedIdea[], asOf: string): EvidenceInput[] {
  const unique = [...new Map(ideas.map((idea) => [idea.id, idea])).values()];
  const sponsors = unique.flatMap((idea) => (idea.sponsors ?? []).map((sponsor) => ({ ...sponsor, idea })));
  const payer = (sponsor: { name?: string; group?: string }) => sponsor.group ?? `name:${sponsor.name?.trim().toLowerCase()}`;
  const problemsByPayer = new Map<string, Set<string>>();
  for (const sponsor of sponsors) {
    const seen = problemsByPayer.get(payer(sponsor)) ?? new Set<string>();
    problemsByPayer.set(payer(sponsor), seen.add(sponsor.idea.id));
  }
  const amounts = sponsors.map((sponsor) => sponsor.amount).sort((a, b) => a - b);
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const notOwner = sponsors.filter((s) => s.name?.trim().toLowerCase() !== s.idea.owner?.trim().toLowerCase());
  const metric = (id: string, title: string, value: number, unit: string, dimensions: string[], text?: string): EvidenceInput => ({
    id: `internal:${id}`,
    side: "internal",
    source: "site",
    kind: "metric",
    title,
    value,
    unit,
    date: asOf,
    ...(text ? { text } : {}),
    dimensions,
  });
  const items = [
    metric("problems-submitted", "Problems people submitted", unique.length, "problems", ["pull"]),
    metric("problems-paid-for", "Problems someone paid to unlock", unique.filter((idea) => idea.sponsors?.length).length, "problems", ["pull", "pricing"]),
    metric("payments", "Payments made", amounts.length, "payments", ["pricing"]),
    metric("raised", "Total paid to unlock problems", total, "GBP", ["pricing"], "Paid through the site. It isn't investment and it isn't recurring."),
    metric("people-who-paid", "Different people who paid", problemsByPayer.size, "people", ["pull"]),
    metric(
      "repeat-payers",
      "People who paid for more than one problem",
      [...problemsByPayer.values()].filter((problems) => problems.size > 1).length,
      "people",
      ["retention", "pull"],
    ),
    metric(
      "paid-by-someone-else",
      "Payments from someone other than the problem's owner",
      notOwner.length,
      "payments",
      ["pull"],
      "Matched on the first name shown on the site, so treat it as rough.",
    ),
  ];
  if (amounts.length) {
    items.push(metric("median-payment", "Median payment", amounts[Math.floor((amounts.length - 1) / 2)]!, "GBP", ["pricing"]));
    items.push(metric("largest-payment", "Largest payment", amounts.at(-1)!, "GBP", ["pricing"]));
  }
  // Money per week since day one, so growth can be read from a base and not a percentage.
  const weekly = new Map<number, number>();
  for (const { at, amount } of unique.flatMap((idea) => idea.paid ?? [])) {
    const week = Math.floor(daysBetween(DAY_ONE, at.slice(0, 10)) / 7) + 1;
    weekly.set(week, (weekly.get(week) ?? 0) + amount);
  }
  for (const [week, amount] of [...weekly].sort(([a], [b]) => a - b)) {
    items.push(metric(`raised-week-${week}`, `Paid in week ${week}`, amount, "GBP", ["growth"], week < 1 ? "Before day one." : undefined));
  }
  return items;
}

export interface BuildDay {
  day: number;
  /** The app's name, taken from its link. */
  name: string;
  link?: string;
  /** True for a day that ran out of clock without shipping. */
  wrecked?: boolean;
  /** How long the build took, as h:mm:ss. */
  buildTime?: string;
}

/** Speed evidence from the days built so far: what shipped, what didn't and how long a build takes. */
export function fromBuildDays(days: BuildDay[], asOf: string): EvidenceInput[] {
  const shipped = days.filter((day) => !day.wrecked);
  const minutes = days
    .flatMap((day) => (day.buildTime ? [day.buildTime.split(":").map(Number)] : []))
    .map(([h = 0, m = 0]) => h * 60 + m)
    .sort((a, b) => a - b);
  // Pace is per build day, not per calendar day: the stream runs on weekdays.
  const items = fromApps(shipped, asOf).filter((item) => item.id !== "internal:apps-per-day");
  const speed = (id: string, title: string, value: number, unit: string): EvidenceInput => ({
    id: `internal:${id}`,
    side: "internal",
    source: "site",
    kind: "metric",
    title,
    value,
    unit,
    date: asOf,
    tags: ["velocity"],
  });
  items.push(speed("build-days", "Build days so far", days.length, "days"));
  if (days.length) items.push(speed("shipped-per-build-day", "Share of build days that shipped an app", Math.round((shipped.length / days.length) * 100), "%"));
  items.push(speed("days-shipwrecked", "Build days that ran out of clock without shipping", days.length - shipped.length, "days"));
  if (minutes.length) items.push(speed("median-build-time", "Median time from problem to shipped app", minutes[Math.floor((minutes.length - 1) / 2)]!, "minutes"));
  return items;
}

/** Reads the build days out of the site's `src/data/days.ts`, which keeps them as a `history` object keyed by day. */
export function parseSiteHistory(source: string): { days: BuildDay[]; ideas: FeedIdea[] } {
  const start = source.indexOf("export const history");
  if (start < 0) return { days: [], ideas: [] };
  const days: BuildDay[] = [];
  const ideas: FeedIdea[] = [];
  const end = source.indexOf("\n};", start);
  for (const entry of source.slice(start, end < 0 ? undefined : end).split(/\n {2}(?=\d+: \{)/).slice(1)) {
    const day = Number(/^(\d+):/.exec(entry)?.[1]);
    const field = (name: string) => new RegExp(`\\b${name}: "([^"]*)"`).exec(entry)?.[1];
    const link = field("appUrl");
    const id = field("id");
    if (!day) continue;
    const buildTime = field("buildTime");
    days.push({
      day,
      name: link?.replace(/\/$/, "").split("/").pop() || `day ${day}`,
      ...(link ? { link } : {}),
      ...(/\bwrecked: true/.test(entry) ? { wrecked: true } : {}),
      ...(buildTime ? { buildTime } : {}),
    });
    const sponsors = [...entry.matchAll(/\{ name: "([^"]*)", amount: (\d+(?:\.\d+)?)/g)].map(([, name, amount]) => ({ name: name!, amount: Number(amount) }));
    if (id) ideas.push({ id, owner: field("owner"), sponsors });
  }
  return { days, ideas };
}
