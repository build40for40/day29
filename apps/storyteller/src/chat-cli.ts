import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { parseFramework, parsePack } from "@day29/evidence";
import startupSuccess from "@day29/evidence/frameworks/startup-success.json" with { type: "json" };
import publicCases from "../../../.claude/skills/pitch-brain/references/public-cases.json" with { type: "json" };
import { board, type ChatState, type Cited, compareIdeas, DEFAULT_GOAL, newChat, OPENING, openDimensions, packFrom, position, type Precedent, takeTurn } from "./chat.ts";
import { FAKE_TURNS, fakeClaude } from "./fake-claude.ts";
import { createClient, modelFrom } from "./index.ts";
import { withLinks } from "./links.ts";
import { groupLines, PASTE_GAP_MS } from "./paste.ts";

const usage = `Usage: pnpm chat [pack.json] [--fake]

Talk a company through the success framework. It asks, you answer or paste data, and it cites Paul Graham and Lenny as it goes.
Give it an evidence pack to start from what's already known.
  --fake   a short scripted chat instead of calling Claude (no key needed)
  --idea <name>     talk about one idea from inside a bigger project, like one of the 40 apps. The chat is saved
                    in data/chats/ and picks up where it left off next time
  --project <name>  the bigger project the idea sits in (default: 40 for 40)
  --compare         line up every saved idea side by side, no Claude needed
  --goal   what you're trying to do. Defaults to getting into Y Combinator with early signal

While chatting:
  /file <path>   read a file in as your answer (a CSV, notes, an export)
  a link         paste up to three links in an answer and it reads those pages (public pages only, not video)
  /score         the bet and the proof so far, and what it'll ask about next
  /position      end on how the company could position itself
  /save <path>   write the evidence gathered so far as a pack somewhere else. It's kept in data/chat-pack.json
                 after every answer anyway (data/ is gitignored)
  /quit`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { fake: { type: "boolean" }, goal: { type: "string" }, idea: { type: "string" }, project: { type: "string" }, compare: { type: "boolean" }, help: { type: "boolean", short: "h" } },
});
if (values.help || positionals.length > 1) {
  console.log(usage);
  process.exit(values.help ? 0 : 2);
}

// pnpm runs us from the package folder, so resolve paths against where the command was typed.
const cwd = process.env.INIT_CWD ?? process.cwd();
const rootEnv = resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const framework = parseFramework(startupSuccess);

// One saved chat per idea, in the gitignored data folder, so ideas can be picked up again and compared.
const chats = resolve(import.meta.dirname, "../../../data/chats");
const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const ideaFile = values.idea ? resolve(chats, `${slug(values.idea)}.json`) : undefined;

if (values.compare) {
  const saved = existsSync(chats) ? readdirSync(chats).filter((name) => name.endsWith(".json")) : [];
  if (!saved.length) {
    console.log("No saved ideas yet. Start one with: pnpm chat --idea <name>");
    process.exit(0);
  }
  const rows = compareIdeas(framework, saved.map((name) => JSON.parse(readFileSync(resolve(chats, name), "utf8")) as ChatState));
  const part = (p: { score: number; max: number; notYet: number }) => `${p.score}/${p.max} (${p.notYet} not yet)`.padEnd(18);
  console.log(`${"Idea".padEnd(22)}${"Stage".padEnd(16)}${"Bet".padEnd(18)}${"Proof".padEnd(18)}Ask next`);
  for (const row of rows) {
    console.log(`${row.subject.padEnd(22)}${row.stage.padEnd(16)}${part(row.bet)}${part(row.proof)}${row.gap ?? "nothing"}${row.failureModes ? `  ! ${row.failureModes} warning signs` : ""}`);
  }
  console.log("\nStrongest proof first. Scores are out of what's been asked so far, so an idea with lots of \"not yet\" isn't weak, just unexplored.");
  process.exit(0);
}

const apiKey = process.env.ANTHROPIC_API_KEY ?? "";
if (!values.fake && !apiKey) {
  console.error("ANTHROPIC_API_KEY isn't set. Put it in .env at the repo root, or try --fake.");
  process.exit(2);
}
const client = values.fake ? createClient("fake", fakeClaude(FAKE_TURNS).fetch) : createClient(apiKey);
const model = modelFrom(process.env);
const seed = positionals[0] ? parsePack(JSON.parse(readFileSync(resolve(cwd, positionals[0]), "utf8"))) : undefined;
const resumed = ideaFile && existsSync(ideaFile);
let state: ChatState = resumed
  ? (JSON.parse(readFileSync(ideaFile, "utf8")) as ChatState)
  : newChat(values.idea, seed, values.idea ? (values.project ?? "40 for 40") : undefined);
// Every chat is kept as it goes, so a closed terminal loses nothing. An idea chat keeps its whole state to pick up later.
// A company chat keeps its evidence as a pack, which is what the pitch brain reads next.
const chatPack = resolve(import.meta.dirname, "../../../data/chat-pack.json");
const save = () => {
  if (ideaFile) {
    mkdirSync(chats, { recursive: true });
    writeFileSync(ideaFile, `${JSON.stringify(state, null, 2)}\n`);
  } else if (!values.fake) {
    mkdirSync(dirname(chatPack), { recursive: true });
    writeFileSync(chatPack, `${JSON.stringify(packFrom(state), null, 2)}\n`);
  }
};
const goal = values.goal ?? DEFAULT_GOAL;

// The pitch brain's researched public cases double as precedents: startups as they described themselves early on.
const precedents: Precedent[] = publicCases.cases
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

function show(cited: Cited): void {
  console.log(`\n${cited.text}`);
  if (cited.footnotes.length) console.log(`\nSources\n${cited.footnotes.join("\n")}`);
  console.log();
}

function score(): void {
  const { bet, proof } = board(framework, state);
  console.log(`\n${state.subject}${state.stageKnown ? `, ${state.stage}` : ""}`);
  console.log(`Bet ${bet.score}/${bet.max} (${bet.notYet} not yet)   Proof ${proof.score}/${proof.max} (${proof.notYet} not yet)`);
  for (const d of framework.dimensions) {
    const read = state.scores[d.id];
    console.log(`  ${read ? read.score : "·"}  ${d.name}${read ? `: ${read.why}` : ""}`);
  }
  for (const sign of state.failureModes) console.log(`  ! ${sign}`);
  const next = openDimensions(framework, state)[0];
  console.log(next ? `Next up: ${next.name}\n` : "Nothing left to ask. Try /position.\n");
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
console.log(`${OPENING}\n\n(/score, /file <path>, /position, /save <path>, /quit)\n`);
if (resumed) console.log(`Picking ${state.subject} back up: ${state.asked.length} questions in. /score shows where it stands.\n`);
else if (values.idea) console.log(`This chat is about ${state.subject}, one idea inside ${state.partOf}. Tell me what it is and who's used it.\n`);
if (seed) console.log(`Starting from ${seed.items.length} pieces of evidence about ${seed.subject}.\n`);

let open = true;
rl.on("close", () => (open = false));
// Piped input can close before a slow turn comes back, and prompting a closed readline throws.
const prompt = () => open && rl.prompt();
rl.setPrompt("> ");
prompt();
// Lines are queued as they arrive (not rl.question), so piped input and anything typed ahead isn't lost.
const queue: string[] = [];
let wake: (() => void) | undefined;
rl.on("line", (line) => {
  queue.push(line);
  wake?.();
});
rl.on("close", () => wake?.());
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** The next message or messages. In a terminal, a paste of many lines comes back as one answer. */
async function nextLines(): Promise<string[] | undefined> {
  while (!queue.length) {
    if (!open) return undefined;
    await new Promise<void>((done) => (wake = done));
  }
  if (!process.stdin.isTTY) return groupLines([queue.shift() as string]);
  // Wait for the paste to finish. A last line with no newline sits in the prompt until Enter, so wait for that too.
  let seen = 0;
  while (queue.length > seen || (open && rl.line.length > 0)) {
    seen = queue.length;
    await pause(PASTE_GAP_MS);
  }
  return groupLines(queue.splice(0));
}

let quit = false;
while (!quit) {
  const lines = await nextLines();
  if (!lines) break;
  for (const line of lines) {
    const [command, ...rest] = line.split(" ");
    const arg = rest.join(" ").trim();
    try {
      if (command === "/quit") {
        quit = true;
        break;
      }
      if (command === "/score") score();
      else if (command === "/save") {
        const out = resolve(cwd, arg || "data/chat-pack.json");
        mkdirSync(dirname(out), { recursive: true });
        writeFileSync(out, `${JSON.stringify(packFrom(state), null, 2)}\n`);
        console.log(`Wrote ${state.items.length} pieces of evidence to ${arg || "data/chat-pack.json"}\n`);
      } else if (command === "/position") {
        score();
        show(await position(client, model, framework, state, precedents, goal));
      } else {
        const typed = command === "/file" ? `Here's ${arg}:\n\n${readFileSync(resolve(cwd, arg), "utf8")}` : line;
        // Any link in the answer gets read, so "it's on our site" works as an answer.
        const { text, notes } = await withLinks(typed);
        for (const note of notes) console.log(`(${note})`);
        const result = await takeTurn(client, model, framework, state, text, precedents, goal);
        state = result.state;
        save();
        show(result.cited);
        const { followUp, why } = result.turn.next;
        console.log(`(Why this question${followUp ? `, rule ${followUp}` : ""}: ${why})\n`);
        if (result.turn.done) console.log("That's every question I had. /position for the ending, or keep talking.\n");
      }
    } catch (error) {
      console.error(`${error instanceof Error ? error.message : error}\n`);
    }
  }
  if (!quit) prompt();
}
rl.close();
