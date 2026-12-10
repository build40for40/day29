import Anthropic from "@anthropic-ai/sdk";
import type { EvidencePack } from "@day29/evidence";

export const DEFAULT_MODEL = "claude-sonnet-5-5";
export const MAX_TOKENS = 16_000;

export const SYSTEM_PROMPT = `You are the storyteller for 40 for 40, a team that built 40 apps in 40 days live on Twitch.
You get an evidence pack as JSON: facts, numbers, quotes and benchmarks about a company or team.
Write an evidence pitch in Markdown for an accelerator application (think Y Combinator):
- Open with a one-sentence idea anyone understands.
- Then the story the evidence tells, with the strongest numbers set against their benchmarks.
- Say why this team is uniquely placed to build it.
- Back every claim with the evidence item id in brackets, like [internal:apps-shipped]. Never invent numbers.
- Close with what the evidence doesn't show yet.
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
export async function tellStory(client: Anthropic, model: string, pack: EvidencePack): Promise<string> {
  const message = await client.messages.create({
    model,
    max_tokens: MAX_TOKENS,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: `Here is the evidence pack:\n\n${JSON.stringify(pack, null, 2)}` }],
  });
  if (message.stop_reason === "refusal") throw new RefusalError("Claude declined to tell this one.");
  return message.content
    .flatMap((block) => (block.type === "text" ? [block.text] : []))
    .join("")
    .trim();
}
