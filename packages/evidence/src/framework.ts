import { z } from "zod";
import type { EvidenceItem, EvidencePack } from "./index.ts";

/**
 * The success framework: what a successful startup looks like, as dimensions.
 * Each dimension asks a question, says which evidence answers it and what to ask for when it's missing.
 *
 * The loop: data comes in, `assess` scores it against the framework, and the gaps decide what to ask for next.
 * The more data a company gives, the more confident the read, and the stage moves from explore to focus to commit.
 */
/** Where a company is. A dimension is only scored once the company has reached its `scorableFrom` stage. */
export const CompanyStage = z.enum(["idea", "pre-fit", "early-traction", "scaling"]);
export type CompanyStage = z.infer<typeof CompanyStage>;
export const STAGE_ORDER: CompanyStage[] = ["idea", "pre-fit", "early-traction", "scaling"];

/** Something the framework rests on: a Paul Graham essay, or a Lenny post or podcast interview. The bot cites these and nothing else. */
export const Source = z.object({
  /** Short id used in citations, e.g. `pg-growth` or `L-retention`. */
  id: z.string().min(1),
  by: z.enum(["pg", "lenny"]),
  kind: z.enum(["essay", "post", "podcast"]),
  title: z.string().min(1),
  /** The guest or co-author, for interviews. */
  person: z.string().optional(),
  /** A year, or an ISO date. Benchmarks are read against the market of their time. */
  date: z.string().optional(),
  url: z.url().optional(),
  /** The point it supports, paraphrased. */
  supports: z.string().optional(),
});
export type Source = z.infer<typeof Source>;

export const Dimension = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /** The question this dimension asks of a company. */
  question: z.string().min(1),
  /** Evidence matches when it lists this dimension, or when its kind, source or any tag is listed here. */
  answeredBy: z
    .object({
      kinds: z.array(z.string()).default([]),
      sources: z.array(z.string()).default([]),
      tags: z.array(z.string()).default([]),
    })
    .default({ kinds: [], sources: [], tags: [] }),
  /** How many matching items make this dimension solid. */
  target: z.number().int().positive().default(3),
  /** How much this dimension matters relative to the others. */
  weight: z.number().positive().default(1),
  /** What to ask the company for when this dimension is thin. */
  ask: z.string().min(1),
  /** How a person or Claude scores the quality of the evidence, 1 to 5. Coverage is scored by code; quality isn't. */
  scoring: z.string().optional(),
  /** The bet can be judged from an idea. The proof only fills in once there's a product. */
  group: z.enum(["bet", "proof"]).optional(),
  /** The earliest company stage at which this can be scored. */
  scorableFrom: CompanyStage.default("idea"),
  /** What a 0, 1, 2 and 3 look like, in that order. */
  scale: z.array(z.string().min(1)).length(4).optional(),
  /** Whose method leads on this dimension. */
  leads: z.enum(["pg", "lenny", "both"]).optional(),
  /** Benchmarks, each with its date, and where the two methods disagree. */
  benchmarks: z.array(z.string()).default([]),
  disagreement: z.string().optional(),
  /** Ids of the sources this dimension rests on. */
  sources: z.array(z.string()).default([]),
});
export type Dimension = z.infer<typeof Dimension>;

export const Framework = z.object({
  name: z.string().min(1),
  version: z.string().min(1),
  /** Whose framework it is, and whether it's settled. */
  owner: z.string().optional(),
  status: z.enum(["draft", "settled"]).default("draft"),
  dimensions: z.array(Dimension).min(1),
  /**
   * What to ask next when an answer looks a certain way. These are the sources' own follow-ups,
   * so the next question comes from what the founder just said and not only from what's missing.
   */
  followUps: z
    .array(
      z.object({
        id: z.string().min(1),
        /** The dimension the follow-up digs into. */
        dimension: z.string().min(1),
        /** What the answer looks like. */
        when: z.string().min(1),
        /** What to ask next. */
        ask: z.string().min(1),
        /** Empty when the follow-up is ours and not the sources'. */
        sources: z.array(z.string()).default([]),
      }),
    )
    .default([]),
  /** Warning signs to check before scoring, each with the source ids behind it. */
  failureModes: z.array(z.object({ sign: z.string().min(1), sources: z.array(z.string()).default([]) })).default([]),
  /** Everything the framework cites. */
  sources: z.array(Source).default([]),
});
export type Framework = z.infer<typeof Framework>;

export type Stage = "explore" | "focus" | "commit";

export interface DimensionRead {
  id: string;
  name: string;
  question: string;
  /** Ids of the evidence items that answer it. */
  evidence: string[];
  /** 0 to 1: how much of the target has been met. */
  coverage: number;
  status: "missing" | "thin" | "solid";
}

export interface Assessment {
  framework: string;
  subject: string;
  /** 0 to 1: weighted coverage across every dimension. */
  readiness: number;
  /** explore below a third, focus below two thirds, commit above. */
  stage: Stage;
  dimensions: DimensionRead[];
  /** What to ask for next, most valuable first: weight times what's still missing. */
  nextAsks: { dimension: string; ask: string; gain: number }[];
  /** Evidence that answers no dimension: either noise, or a sign the framework is missing something. */
  unmatched: string[];
}

export function parseFramework(input: unknown): Framework {
  const result = Framework.safeParse(input);
  if (!result.success) throw new Error(`Not a valid framework:\n${z.prettifyError(result.error)}`);
  const known = new Set(result.data.sources.map((source) => source.id));
  const cited = [...result.data.dimensions, ...result.data.followUps, ...result.data.failureModes].flatMap((entry) => entry.sources);
  const unknown = [...new Set(cited.filter((id) => !known.has(id)))];
  const dimensionIds = new Set(result.data.dimensions.map((dimension) => dimension.id));
  const lost = result.data.followUps.filter((followUp) => !dimensionIds.has(followUp.dimension)).map((followUp) => followUp.id);
  if (lost.length) throw new Error(`These follow-ups point at dimensions the framework doesn't have: ${lost.join(", ")}`);
  if (unknown.length) throw new Error(`The framework cites sources that aren't in its index: ${unknown.join(", ")}`);
  return result.data;
}

export function matches(dimension: Dimension, item: EvidenceItem): boolean {
  const { kinds, sources, tags } = dimension.answeredBy;
  return (
    item.dimensions.includes(dimension.id) ||
    kinds.includes(item.kind) ||
    sources.includes(item.source) ||
    item.tags.some((tag) => tags.includes(tag))
  );
}

/** Scores a pack against a framework: coverage per dimension, overall readiness, stage and the next asks. */
export function assess(framework: Framework, pack: EvidencePack, limit = 3): Assessment {
  const totalWeight = framework.dimensions.reduce((sum, d) => sum + d.weight, 0);
  const used = new Set<string>();

  const dimensions = framework.dimensions.map((d): DimensionRead => {
    const evidence = pack.items.filter((item) => matches(d, item)).map((item) => item.id);
    evidence.forEach((id) => used.add(id));
    const coverage = Math.min(1, evidence.length / d.target);
    const status = coverage === 0 ? "missing" : coverage < 1 ? "thin" : "solid";
    return { id: d.id, name: d.name, question: d.question, evidence, coverage: round(coverage), status };
  });

  const readiness = round(
    framework.dimensions.reduce((sum, d, i) => sum + d.weight * dimensions[i]!.coverage, 0) / totalWeight,
  );

  const nextAsks = framework.dimensions
    .map((d, i) => ({ dimension: d.id, ask: d.ask, gain: round((d.weight * (1 - dimensions[i]!.coverage)) / totalWeight) }))
    .filter((a) => a.gain > 0)
    .sort((a, b) => b.gain - a.gain || a.dimension.localeCompare(b.dimension))
    .slice(0, limit);

  return {
    framework: `${framework.name} ${framework.version}`,
    subject: pack.subject,
    readiness,
    stage: readiness < 1 / 3 ? "explore" : readiness < 2 / 3 ? "focus" : "commit",
    dimensions,
    nextAsks,
    unmatched: pack.items.filter((item) => !used.has(item.id)).map((item) => item.id),
  };
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
