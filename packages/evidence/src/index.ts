import { z } from "zod";

/**
 * One piece of evidence: a fact, a number or a quote, with where it came from.
 * Internal and external collectors both produce these, and the storyteller only reads these,
 * so this shape is the contract between every part of the day.
 */
export const EvidenceItem = z.object({
  /** Stable id, unique within a pack, e.g. `internal:apps-shipped`. */
  id: z.string().min(1),
  /** Who collected it: our own 40 for 40 data, or the outside world. */
  side: z.enum(["internal", "external"]),
  /** Where it came from, e.g. `github`, `whatsapp`, `superthread`, `s-1`, `benchmark`. */
  source: z.string().min(1),
  /** What sort of evidence it is. */
  kind: z.enum(["metric", "benchmark", "milestone", "quote", "story"]),
  /** A short human title, e.g. "Apps shipped". */
  title: z.string().min(1),
  /** For metrics and benchmarks: the number and its unit. */
  value: z.number().optional(),
  unit: z.string().optional(),
  /** For quotes and stories: the words themselves. */
  text: z.string().optional(),
  /** ISO date (YYYY-MM-DD) the evidence is about, if it has one. */
  date: z.iso.date().optional(),
  /** A public link that backs it up. */
  link: z.url().optional(),
  /** Free-form tags, e.g. `velocity`, `founder-market-fit`. */
  tags: z.array(z.string()).default([]),
  /** Framework dimensions this answers, by id (see `framework.ts`). A collector can set these, or the framework's rules match it. */
  dimensions: z.array(z.string()).default([]),
});
export type EvidenceItem = z.infer<typeof EvidenceItem>;
/** What a collector writes: like an item, but `tags` and `dimensions` can be left out. */
export type EvidenceInput = z.input<typeof EvidenceItem>;

/** A bundle of evidence about one company or team, ready for the storyteller. */
export const EvidencePack = z.object({
  /** Who the pack is about, e.g. "40 for 40". */
  subject: z.string().min(1),
  /** When it was put together, as an ISO timestamp. */
  generatedAt: z.iso.datetime({ offset: true }),
  items: z.array(EvidenceItem),
});
export type EvidencePack = z.infer<typeof EvidencePack>;

/** Parses unknown input (say, a JSON file) into a pack, throwing a readable error when it doesn't fit. */
export function parsePack(input: unknown): EvidencePack {
  const result = EvidencePack.safeParse(input);
  if (!result.success) throw new Error(`Not a valid evidence pack:\n${z.prettifyError(result.error)}`);
  return result.data;
}

/** Joins items from several collectors into one pack. Later items with the same id win. */
export function buildPack(subject: string, generatedAt: Date, ...sources: EvidenceInput[][]): EvidencePack {
  const byId = new Map<string, EvidenceItem>();
  for (const input of sources.flat()) {
    const item = EvidenceItem.parse(input);
    byId.set(item.id, item);
  }
  const items = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
  return { subject, generatedAt: generatedAt.toISOString(), items };
}

export * from "./framework.ts";
