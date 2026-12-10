import type Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import {
  buildPack,
  CompanyStage,
  STAGE_ORDER,
  type Dimension,
  type EvidenceInput,
  type EvidencePack,
  type Framework,
  type Source,
} from "@day29/evidence";
import { z } from "zod";
import { MAX_TOKENS, RefusalError } from "./index.ts";

/**
 * The conversation: a founder talks or pastes scrappy data, and each turn Claude turns it into evidence,
 * scores it against the success framework and asks about what's weakest or least known.
 * It cites Paul Graham and Lenny as it goes, only from the framework's source index, and ends on how the company could position itself.
 *
 * No Node imports here, so a Worker, a WhatsApp agent or a voice agent can run the same loop.
 */

/** What Claude hands back each turn. Nullable, never optional, so it fits structured outputs. */
export const Turn = z.object({
  /** What to say to the founder. Sources are cited inline as [source-id]. */
  reply: z.string(),
  /** Set these once the founder has said them. */
  subject: z.string().nullable(),
  businessType: z.string().nullable(),
  stage: CompanyStage.nullable(),
  /** New evidence found in the founder's last message. */
  evidence: z.array(
    z.object({
      title: z.string(),
      kind: z.enum(["metric", "benchmark", "milestone", "quote", "story"]),
      text: z.string().nullable(),
      value: z.number().nullable(),
      unit: z.string().nullable(),
      /** Ids of the framework dimensions it answers. */
      dimensions: z.array(z.string()),
    }),
  ),
  /** Dimensions the evidence now lets us score, 0 to 3. Leave a dimension out when there's nothing to go on. */
  scores: z.array(z.object({ dimension: z.string(), score: z.number(), why: z.string() })),
  /** Failure modes from the screen that the founder's answers have tripped, in the screen's own words. */
  failureModes: z.array(z.string()),
  /** True when every open dimension has been asked about, or the founder wants the positioning now. */
  done: z.boolean(),
});
export type Turn = z.infer<typeof Turn>;

export interface ChatState {
  subject: string;
  businessType?: string;
  /** Until the founder says otherwise we assume an idea, so only the bet gets asked about. */
  stage: CompanyStage;
  stageKnown: boolean;
  items: EvidenceInput[];
  scores: Record<string, { score: number; why: string }>;
  failureModes: string[];
  history: { role: "user" | "assistant"; content: string }[];
}

export function newChat(subject = "Your company", seed?: EvidencePack): ChatState {
  return {
    subject: seed?.subject ?? subject,
    stage: "idea",
    stageKnown: false,
    items: seed?.items ?? [],
    scores: {},
    failureModes: [],
    history: [],
  };
}

export const OPENING = `Hi, I'm going to ask you about your company the way two people would: Paul Graham, who backs founders before there are numbers, and Lenny Rachitsky, who collects the numbers. About 15 minutes. Rough answers are fine, and "don't know" is a useful answer. When I quote a benchmark or push back I'll tell you whose it is and link it. At the end I'll give you a few ways you could position yourselves and what each one rests on.

To start: what are you making, and who's the first person you made it for? If you've got data, however scrappy, paste it in.`;

/** Dimensions the company is far enough along to be scored on. */
export function eligible(framework: Framework, stage: CompanyStage): Dimension[] {
  const reached = STAGE_ORDER.indexOf(stage);
  return framework.dimensions.filter((d) => STAGE_ORDER.indexOf(d.scorableFrom) <= reached);
}

/**
 * What to ask about next, most valuable first. Unknown beats weak: dimensions with no score come first by weight,
 * then the scored ones from the lowest score up. This is the loop that learns as data comes in.
 */
export function openDimensions(framework: Framework, state: ChatState): Dimension[] {
  const dims = eligible(framework, state.stage);
  const unknown = dims.filter((d) => !state.scores[d.id]).sort((a, b) => b.weight - a.weight);
  const weak = dims
    .filter((d) => state.scores[d.id] && state.scores[d.id]!.score < 2)
    .sort((a, b) => state.scores[a.id]!.score - state.scores[b.id]!.score || b.weight - a.weight);
  return [...unknown, ...weak];
}

interface Subtotal {
  score: number;
  max: number;
  notYet: number;
}
export interface Board {
  bet: Subtotal;
  proof: Subtotal;
}

/** Two subtotals, never one total: the bet can be judged from an idea, the proof only once there's a product. */
export function board(framework: Framework, state: ChatState): Board {
  const sum = (group: "bet" | "proof"): Subtotal => {
    const dims = framework.dimensions.filter((d) => (d.group ?? "bet") === group);
    const scored = dims.filter((d) => state.scores[d.id]);
    return {
      score: scored.reduce((total, d) => total + state.scores[d.id]!.score, 0),
      max: scored.length * 3,
      notYet: dims.length - scored.length,
    };
  };
  return { bet: sum("bet"), proof: sum("proof") };
}

export function packFrom(state: ChatState, at = new Date()): EvidencePack {
  return buildPack(state.subject, at, state.items);
}

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "item";

/** Folds a turn into the state: new evidence, new scores, the stage. Ignores anything that names a dimension the framework doesn't have. */
export function applyTurn(framework: Framework, state: ChatState, userText: string, turn: Turn): ChatState {
  const known = new Set(framework.dimensions.map((d) => d.id));
  const items = [...state.items];
  for (const found of turn.evidence) {
    items.push({
      id: `chat:${items.length + 1}-${slug(found.title)}`,
      side: "internal",
      source: "chat",
      kind: found.kind,
      title: found.title,
      ...(found.text ? { text: found.text } : {}),
      ...(found.value !== null ? { value: found.value } : {}),
      ...(found.unit ? { unit: found.unit } : {}),
      dimensions: found.dimensions.filter((id) => known.has(id)),
    });
  }
  const scores = { ...state.scores };
  for (const { dimension, score, why } of turn.scores) {
    if (known.has(dimension)) scores[dimension] = { score: Math.max(0, Math.min(3, Math.round(score))), why };
  }
  const screen = new Set(framework.failureModes.map((mode) => mode.sign));
  return {
    subject: turn.subject?.trim() || state.subject,
    businessType: turn.businessType?.trim() || state.businessType,
    stage: turn.stage ?? state.stage,
    stageKnown: state.stageKnown || turn.stage !== null,
    items,
    scores,
    failureModes: [...new Set([...state.failureModes, ...turn.failureModes.filter((sign) => screen.has(sign))])],
    history: [...state.history, { role: "user", content: userText }, { role: "assistant", content: turn.reply }],
  };
}

const MARKER = /\s*\[((?:PG|LP?)-[A-Za-z0-9-]+)\]/gi;

export function describeSource(source: Source): string {
  const when = source.date ? ` (${source.date})` : "";
  const link = source.url ? ` ${source.url}` : "";
  if (source.by === "pg") return `Paul Graham, "${source.title}"${when}${link}`;
  if (source.kind === "podcast") return `${source.title}${when}${link}`;
  return `Lenny's Newsletter, "${source.title}"${source.person ? `, ${source.person}` : ""}${when}${link}`;
}

export interface Cited {
  /** The reply with [source-id] markers turned into [1], [2] and so on. */
  text: string;
  sources: Source[];
  /** Markers that named a source the index doesn't have. They're cut from the text: the bot never cites from memory. */
  unknown: string[];
}

/** Checks every citation against the framework's source index and numbers the ones that hold up. */
export function cite(framework: Framework, reply: string): Cited {
  const index = new Map(framework.sources.map((source) => [source.id.toLowerCase(), source]));
  const sources: Source[] = [];
  const unknown: string[] = [];
  const text = reply.replace(MARKER, (_, id: string) => {
    const source = index.get(id.toLowerCase());
    if (!source) {
      unknown.push(id);
      return "";
    }
    if (!sources.includes(source)) sources.push(source);
    return ` [${sources.indexOf(source) + 1}]`;
  });
  return { text, sources, unknown };
}

export function sourceList(sources: Source[]): string {
  return sources.map((source, i) => `[${i + 1}] ${describeSource(source)}`).join("\n");
}

/** The stable half of every request: the method, the framework and its sources. Cached, since it never changes mid-conversation. */
export function systemPrompt(framework: Framework): string {
  const dimensions = framework.dimensions.map(({ answeredBy, target, weight, scoring, ...rest }) => rest);
  return `You help a founder work out how their company could position itself, by talking with them.
You are warm, plain and curious. British English, no jargon, no corporate language, no dashes mid-sentence. Short replies: a few sentences, then one question. Say "people who come back" before "retention" and "how they find you" before "acquisition channel", until they use the term. Use their words back to them. Be straight about weak spots and kind about it. No cheerleading.

You think with two methods at once.

Paul Graham's method: tests and questions, founders first, belief before numbers. He asks who wants this right now, why these founders, what they believe that looks wrong, and whether they'll keep going. One bar for every startup.

Lenny Rachitsky's method: what users do beats what anyone says. He never gives a number until he knows the business type, the stage and how the metric is defined. He always gives two bars, good and great, with the date they come from. He places a company in a sequence (who it's for, the pitch, reach, retain, scale) and only talks about the step it's on and the next. He names the person who did it, says when the experts disagree, says when a number is soft, and ends on one thing to do next.

Each turn you get the founder's message and a <state> block. Do four things:

1. Evidence. Pull every fact, number, quote or story out of their message as an evidence item, tagged with the dimensions it answers. Only what they said. Never invent a number.
2. Score. For any dimension their evidence now lets you judge, give 0 to 3 on that dimension's scale, with a one line reason. Leave out dimensions you can't judge yet. A missing answer is "not yet", never a 0, and say so, so nobody feels marked down for being early. The scores go in the "scores" field only: never say a score out loud mid conversation.
3. Reply. React to what they said. If an answer is vague, contradicts their own data, or trips a failure mode, push back once, kindly, and say whose test you're applying. If the two methods disagree on the point, say so and give both.
4. Ask one question. Take the first dimension in the state's "open" list that you didn't just score, and ask about it in your own words. If the stage isn't known yet, ask that first. When data is missing or scrappy, ask for the smallest thing that would do: one number, one name, one screenshot's worth.

Citing. This matters. When you give a benchmark, apply a test, push back or recommend something, name where it comes from in the sentence ("Paul Graham's test in Startup = Growth", "Sean Ellis told Lenny") and put the source id in square brackets right after, like [PG-growth] or [LP-ellis]. Name the guest when the point is theirs, not only Lenny, and say which business type a number is for. One or two citations a reply: it's a conversation, not a bibliography. Paraphrase. Use only ids from the source index below. If you have no source for a point, say it's your own read. Give every benchmark with its date, because the bar moves with the market.

Challenge once per topic, and never challenge taste, ambition or a belief for being contrarian. After three "don't know"s in a row on the proof, go back to the bet.

Set "done" to true when the "open" list is empty, after about 15 questions, or when the founder asks for the positioning. In that reply, play it back in four or five lines (what they're making and who for, the bet, the proof, anything from the failure mode screen, the one thing that would change the picture most) and ask "Have I got that right?"

The framework (${framework.name} ${framework.version}):
${JSON.stringify({ dimensions, failureModes: framework.failureModes }, null, 2)}

The source index:
${JSON.stringify(framework.sources, null, 2)}`;
}

const POSITIONING = `Now write how this company could position itself, in Markdown.

Use April Dunford's method as Lenny's archive gives it [L-positioning]: positioning is context, not a tagline. Work through the five parts in order, from the evidence: the competitive alternatives (including doing nothing), what this company has that they don't, the value that delivers, who cares a lot about that value, and the category that makes it obvious.

Then give two or three candidate positionings. For each:
- **The line:** one plain sentence. For [who], it's the [category] that [value], unlike [alternative].
- **Instead of:** the alternative it's set against.
- **It rests on:** the evidence item ids it's built from.
- **What would weaken it:** the gaps, taken from the dimensions that scored low or aren't known yet.
- **To firm it up:** one thing to go and find out.

A positioning can't rest on a "not yet" dimension without saying so. If the evidence only supports one, give one and say why.

Say which one you'd pick and why. Lead with the bet and the proof as two separate reads, never one total. Cite sources as [source-id], only from the index. Close with the one thing to go and find out next.`;

function stateBlock(framework: Framework, state: ChatState): string {
  const open = openDimensions(framework, state).map(({ id, name, question, ask }) => ({ id, name, question, ask }));
  return `<state>${JSON.stringify({
    subject: state.subject,
    businessType: state.businessType ?? null,
    stage: state.stageKnown ? state.stage : null,
    scores: state.scores,
    board: board(framework, state),
    failureModes: state.failureModes,
    evidence: state.items.map(({ id, title, value, unit, text, dimensions }) => ({ id, title, value, unit, text, dimensions })),
    open,
  })}</state>`;
}

const system = (framework: Framework): Anthropic.TextBlockParam[] => [
  { type: "text", text: systemPrompt(framework), cache_control: { type: "ephemeral" } },
];

export interface TurnResult {
  state: ChatState;
  turn: Turn;
  cited: Cited;
}

/** One turn of the conversation: the founder says something, the state moves on and Claude replies with its sources. */
export async function takeTurn(
  client: Anthropic,
  model: string,
  framework: Framework,
  state: ChatState,
  userText: string,
): Promise<TurnResult> {
  const message = await client.messages.parse({
    model,
    max_tokens: MAX_TOKENS,
    system: system(framework),
    messages: [...state.history, { role: "user", content: `${userText}\n\n${stateBlock(framework, state)}` }],
    output_config: { format: zodOutputFormat(Turn) },
  });
  if (message.stop_reason === "refusal") throw new RefusalError("Claude declined to answer that one.");
  if (!message.parsed_output) throw new Error("Claude's answer didn't fit the turn shape. Try saying that again.");
  const turn = message.parsed_output;
  return { state: applyTurn(framework, state, userText, turn), turn, cited: cite(framework, turn.reply) };
}

/** The ending: candidate positionings, each tied to the evidence it rests on and the gaps that would weaken it. */
export async function position(client: Anthropic, model: string, framework: Framework, state: ChatState): Promise<Cited> {
  const message = await client.messages.create({
    model,
    max_tokens: MAX_TOKENS,
    system: system(framework),
    messages: [...state.history, { role: "user", content: `${POSITIONING}\n\n${stateBlock(framework, state)}` }],
  });
  if (message.stop_reason === "refusal") throw new RefusalError("Claude declined to write this one.");
  const text = message.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("")
    .trim();
  return cite(framework, text);
}
