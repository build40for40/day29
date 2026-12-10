import Anthropic from "@anthropic-ai/sdk";
import type { Assessment, EvidencePack } from "@day29/evidence";

export const DEFAULT_MODEL = "claude-sonnet-5-5";
export const MAX_TOKENS = 16_000;

export const SYSTEM_PROMPT = `You are the storyteller for 40 for 40, a team that built 40 apps in 40 days live on Twitch.
You get an evidence pack as JSON: facts, numbers, quotes and benchmarks about a company or team.
Write an evidence pitch in Markdown for an accelerator application (think Y Combinator):
- Open with a one-sentence idea anyone understands.
- Then the story the evidence tells, with the strongest numbers set against their benchmarks.
- Say why this team is uniquely placed to build it.
- Back every claim with the evidence item id in brackets, like [internal:apps-shipped]. Never invent numbers.
- If an assessment against the success framework is given, match your confidence to its stage (explore: hypotheses, focus: a clear bet, commit: conviction) and close with its gaps and next asks.
- Otherwise close with what the evidence doesn't show yet.
British English, warm and a little funny, no corporate language, and no dashes mid-sentence.`;

export class RefusalError extends Error {
  override name = "RefusalError";
}

export function modelFrom(env: { DAY29_MODEL?: string }): string {
  return env.DAY29_MODEL?.trim() || DEFAULT_MODEL;
}

export function createClient(apiKey: string, fetchFn: typeof fetch = fetch): Anthropic {
  return new Anthropic({ apiKey, maxRetries: 1, timeout: 120_000, fetch: (input, init) => fetchFn(input, init) });
}

/** Asks Claude to turn an evidence pack into a Markdown pitch. */
export async function tellStory(client: Anthropic, model: string, pack: EvidencePack, assessment?: Assessment): Promise<string> {
  let content = `Here is the evidence pack:\n\n${JSON.stringify(pack, null, 2)}`;
  if (assessment) content += `\n\nHere is how it scores against the success framework:\n\n${JSON.stringify(assessment, null, 2)}`;
  const message = await client.messages.create({
    model,
    max_tokens: MAX_TOKENS,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content }],
  });
  if (message.stop_reason === "refusal") throw new RefusalError("Claude declined to tell this one.");
  return message.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("")
    .trim();
}
