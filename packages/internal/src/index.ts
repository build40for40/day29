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
