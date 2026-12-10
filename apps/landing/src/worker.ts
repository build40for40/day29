/**
 * The chat on the website. The page keeps the conversation in the visitor's browser and sends it with each answer,
 * so nothing about a company is stored here. The only thing kept is a count per visitor per day, to cap what
 * a stranger can spend of our Claude credits.
 */
import { DurableObject } from "cloudflare:workers";
import startupSuccess from "../../../packages/evidence/frameworks/startup-success.json";
import { parseFramework } from "../../../packages/evidence/src/index.ts";
import card from "../../../.claude/skills/pitch-brain/references/idea-card.md";
import lines from "../../../.claude/skills/pitch-brain/references/one-liners.md";
import publicCases from "../../../.claude/skills/pitch-brain/references/public-cases.json";
import skill from "../../../.claude/skills/pitch-brain/SKILL.md";
import { application, board, type ChatState, type ChosenIdea, newChat, OPENING, pitch, position, type Precedent, takeTurn } from "../../storyteller/src/chat.ts";
import criteria from "../../../docs/criteria.md";
import { findIdeas, rankIdeas } from "../../storyteller/src/ideas.ts";
import { createClient, modelFrom } from "../../storyteller/src/index.ts";
import { findLinks, publicLink, withLinks } from "../../storyteller/src/links.ts";

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  LIMITER: { idFromName(name: string): unknown; get(id: unknown): { take(kind: Kind, visitor: string): Promise<boolean> } };
  ANTHROPIC_API_KEY?: string;
  DAY29_MODEL?: string;
}

const API = "/day29/api/";
const MAX_CHARS = 12_000;
const TURNS_PER_CHAT = 30;
const MAX_BODY_BYTES = 1_500_000;
/** One link per answer on the website, and less of each page than the terminal keeps. */
const WEB_LINKS = { maxLinks: 1, maxChars: 8_000, allow: publicLink };
const IDEA_COUNT = 5;
const MAX_IDEA_CHARS = 1_500;

type Kind = "chat" | "position" | "ideas" | "rank" | "link";
/** Per day: what one visitor can use, and what everyone together can use. */
const LIMITS: Record<Kind, { each: number; all: number; sorry: string }> = {
  chat: { each: 60, all: 1_500, sorry: "That's all the answers we can take from you today. Come back tomorrow, or run it yourself from the repo." },
  position: { each: 6, all: 200, sorry: "That's all the applications we can write for you today. Come back tomorrow." },
  ideas: { each: 4, all: 120, sorry: "That's all the idea runs we can do for you today. Come back tomorrow." },
  rank: { each: 6, all: 200, sorry: "That's all the rankings we can do for you today. Come back tomorrow." },
  link: { each: 8, all: 300, sorry: "" },
};

const framework = parseFramework(startupSuccess);
const precedents: Precedent[] = (publicCases as { cases: any[] }).cases
  .filter((entry) => entry.kind === "startup")
  .map((entry) => ({
    id: entry.id,
    company: entry.company,
    year: entry.year ?? undefined,
    stage: entry.stage ?? undefined,
    line: entry.line,
    context: entry.context,
    lesson: entry.lesson,
    result: entry.outcome?.result,
    status: entry.source_status,
    url: entry.sources?.[0],
  }));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const sorry = (error: string, status: number) => json({ error }, status);

/**
 * Claude can take over a minute, and a response with no bytes for 100 seconds gets cut off on the way to the browser.
 * So the answer starts straight away as spaces, which JSON ignores, and the real body follows when it's ready.
 */
function slowly(work: () => Promise<unknown>): Response {
  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  const tick = setInterval(() => void writer.write(encoder.encode(" ")).catch(() => {}), 10_000);
  void (async () => {
    let body: unknown;
    try {
      body = await work();
    } catch (error) {
      console.error(error);
      body = { error: error instanceof Error && error.name === "RefusalError" ? error.message : "Claude didn't answer that time. Give it another go." };
    }
    clearInterval(tick);
    await writer.write(encoder.encode(JSON.stringify(body))).catch(() => {});
    await writer.close().catch(() => {});
  })();
  return new Response(readable, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
}

/** Counts by a hash of the address and the day, so no address is ever stored. */
async function visitorKey(request: Request): Promise<string> {
  const address = request.headers.get("cf-connecting-ip") ?? "unknown";
  const day = new Date().toISOString().slice(0, 10);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${day}:${address}`));
  return [...new Uint8Array(digest).slice(0, 12)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** The idea they picked comes from the page, so keep only short text fields and nothing else. */
function readIdea(value: unknown): ChosenIdea | undefined {
  if (typeof value !== "object" || value === null) return undefined;
  const from = value as Record<string, unknown>;
  const text = (key: string) => (typeof from[key] === "string" ? (from[key] as string).trim().slice(0, 300) : undefined);
  const name = text("name");
  if (!name) return undefined;
  return { name, oneLiner: text("oneLiner"), northStar: text("northStar"), tagline: text("tagline"), tier: text("tier") };
}

/** The page sends the chat back each time, so check it has the right shape and isn't enormous before trusting it. */
function readState(value: unknown): ChatState | undefined {
  if (value === null || value === undefined) return newChat();
  const state = value as ChatState;
  const ok =
    typeof state === "object" &&
    typeof state.subject === "string" &&
    typeof state.stage === "string" &&
    Array.isArray(state.items) &&
    Array.isArray(state.asked) &&
    Array.isArray(state.failureModes) &&
    Array.isArray(state.history) &&
    typeof state.scores === "object" &&
    state.scores !== null &&
    state.history.every((turn) => (turn.role === "user" || turn.role === "assistant") && typeof turn.content === "string");
  return ok ? state : undefined;
}

const view = (state: ChatState) => ({
  subject: state.subject,
  stage: state.stageKnown ? state.stage : "not sure yet",
  ...board(framework, state),
  scores: state.scores,
  failureModes: state.failureModes,
});

async function api(request: Request, env: Env): Promise<Response> {
  const route = new URL(request.url).pathname.slice(API.length);

  if (route === "start" && request.method === "GET") {
    return json({
      opening: OPENING,
      dimensions: framework.dimensions.map(({ id, name, group }) => ({ id, name, group })),
      limits: { turnsPerChat: TURNS_PER_CHAT, maxChars: MAX_CHARS },
    });
  }
  if (request.method !== "POST" || !["chat", "position", "pitch", "ideas", "rank"].includes(route)) return sorry("There's nothing here.", 404);
  if (!env.ANTHROPIC_API_KEY) return sorry("The chat isn't switched on yet. Someone on the team needs to add the key.", 503);

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return sorry("That chat has got too long to carry on. Start a new one and paste in the short version.", 413);
  let body: { state?: unknown; message?: unknown; ideas?: unknown; idea?: unknown; others?: unknown };
  try {
    body = JSON.parse(raw);
  } catch {
    return sorry("That didn't arrive in one piece. Try again.", 400);
  }
  const state = readState(body.state);
  if (!state) return sorry("The saved chat doesn't look right. Start again to carry on.", 400);

  const limiter = env.LIMITER.get(env.LIMITER.idFromName("day29"));
  const visitor = await visitorKey(request);
  const client = createClient(env.ANTHROPIC_API_KEY);
  const model = modelFrom(env);

  if (route === "chat") {
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) return sorry("Say something first.", 400);
    if (message.length > MAX_CHARS) return sorry(`That's a bit long. Keep it under ${MAX_CHARS.toLocaleString("en-GB")} characters, or paste a link.`, 400);
    if (state.asked.length >= TURNS_PER_CHAT) return sorry("That's the end of this chat. Ask for the positioning or the big idea, or start again.", 429);
    if (!(await limiter.take("chat", visitor))) return sorry(LIMITS.chat.sorry, 429);
    return slowly(async () => {
      // A link is only read if there's room left in today's allowance. The answer still goes through either way.
      const wantsLink = findLinks(message).length > 0;
      const mayRead = wantsLink && (await limiter.take("link", visitor));
      const { text, notes } = mayRead ? await withLinks(message, fetch, WEB_LINKS) : { text: message, notes: [] as string[] };
      if (wantsLink && !mayRead) notes.push("You've used today's link reads, so I haven't opened that one. Paste the part that matters.");
      else if (findLinks(message).length > WEB_LINKS.maxLinks) notes.push("I read one link per answer here, so I took the first.");
      const result = await takeTurn(client, model, framework, state, text, precedents);
      return {
        state: result.state,
        reply: result.cited.text,
        footnotes: result.cited.footnotes,
        why: result.turn.next.why,
        done: result.turn.done,
        notes,
        board: view(result.state),
        turnsLeft: Math.max(0, TURNS_PER_CHAT - result.state.asked.length),
      };
    });
  }

  if (!state.history.length) return sorry("Answer a few questions first, so there's something to work from.", 400);
  const theirIdeas = typeof body.ideas === "string" ? body.ideas.trim() : "";
  if (route === "rank" && !theirIdeas) return sorry("Type the idea you want ranked first.", 400);
  if (route === "rank" && theirIdeas.length > MAX_IDEA_CHARS) return sorry(`Keep the ideas under ${MAX_IDEA_CHARS.toLocaleString("en-GB")} characters. A line each is plenty.`, 400);
  // The application is the new shape of the positioning, so the two share one daily allowance.
  const kind: Kind = route === "pitch" ? "position" : (route as Kind);
  if (!(await limiter.take(kind, visitor))) return sorry(LIMITS[kind].sorry, 429);
  if (route === "pitch") {
    const idea = readIdea(body.idea);
    const others = (Array.isArray(body.others) ? body.others : []).slice(0, 5).flatMap((other) => readIdea(other) ?? []);
    return slowly(async () => {
      const { pitch: written, reasoning } = await pitch(client, model, framework, state, precedents, idea, others);
      const { line, theyllAsk, goAndGet, otherWays } = written;
      return { line, application: application(written), theyllAsk, goAndGet, otherWays, reasoning: reasoning.text, footnotes: reasoning.footnotes };
    });
  }
  if (route === "position") {
    return slowly(async () => {
      const cited = await position(client, model, framework, state, precedents);
      return { text: cited.text, footnotes: cited.footnotes };
    });
  }
  const method = { skill, card, lines, criteria };
  if (route === "rank") return slowly(() => rankIdeas(client, model, framework, state, method, theirIdeas));
  return slowly(() => findIdeas(client, model, framework, state, method, IDEA_COUNT));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (new URL(request.url).pathname.startsWith(API)) {
      try {
        return await api(request, env);
      } catch (error) {
        console.error(error);
        return sorry("Something broke on our side. Try again in a moment.", 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
};

/** One counter for the whole site. It forgets everything when the day changes. */
export class Limiter extends DurableObject {
  async take(kind: Kind, visitor: string): Promise<boolean> {
    const day = new Date().toISOString().slice(0, 10);
    if ((await this.ctx.storage.get<string>("day")) !== day) {
      await this.ctx.storage.deleteAll();
      await this.ctx.storage.put("day", day);
    }
    const [each, all] = [`${kind}:${visitor}`, `${kind}:all`];
    const counts = await this.ctx.storage.get<number>([each, all]);
    const usedEach = counts.get(each) ?? 0;
    const usedAll = counts.get(all) ?? 0;
    if (usedEach >= LIMITS[kind].each || usedAll >= LIMITS[kind].all) return false;
    await this.ctx.storage.put({ [each]: usedEach + 1, [all]: usedAll + 1 });
    return true;
  }
}
