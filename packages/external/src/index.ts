import type { EvidenceInput } from "@day29/evidence";

/**
 * Collectors for the outside world: benchmarks (revenue per employee, margins), S-1 filings,
 * and any data source with an MCP. Each one turns its source into evidence items.
 *
 * Every benchmark needs a public `link` to where the number came from. No link, no benchmark:
 * the pitch is only as good as the numbers it stands on.
 */

export interface Benchmark {
  /** Short slug, e.g. `revenue-per-employee-seed`. */
  slug: string;
  title: string;
  value: number;
  unit: string;
  /** Public source for the number. */
  link: string;
  /** When the number was published or measured, as YYYY-MM-DD. */
  date?: string;
  tags?: string[];
}

/** Turns a list of sourced benchmarks into evidence items. */
export function fromBenchmarks(benchmarks: Benchmark[]): EvidenceInput[] {
  return benchmarks.map((b) => ({
    id: `external:benchmark-${b.slug}`,
    side: "external",
    source: "benchmark",
    kind: "benchmark",
    title: b.title,
    value: b.value,
    unit: b.unit,
    link: b.link,
    date: b.date,
    tags: b.tags ?? [],
  }));
}
