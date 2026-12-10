import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { createInterface } from "node:readline";
import { parseArgs } from "node:util";
import { parseFramework, parsePack } from "@day29/evidence";
import startupSuccess from "@day29/evidence/frameworks/startup-success.json" with { type: "json" };
import publicCases from "../../../.claude/skills/pitch-brain/references/public-cases.json" with { type: "json" };
import { board, type ChatState, type Cited, DEFAULT_GOAL, newChat, OPENING, openDimensions, packFrom, position, type Precedent, takeTurn } from "./chat.ts";
import { FAKE_TURNS, fakeClaude } from "./fake-claude.ts";
import { createClient, modelFrom } from "./index.ts";

const usage = `Usage: pnpm chat [pack.json] [--fake]

Talk a company through the success framework. It asks, you answer or paste data, and it cites Paul Graham and Lenny as it goes.
Give it an evidence pack to start from what's already known.
  --fake   a short scripted chat instead of calling Claude (no key needed)
  --goal   what you're trying to do. Defaults to getting into Y Combinator with early signal

While chatting:
  /file <path>   read a file in as your answer (a CSV, notes, an export)
  /score         the bet and the proof so far, and what it'll ask about next
  /position      end on how the company could position itself
  /save <path>   write the evidence gathered so far as a pack (data/ is gitignored)
  /quit`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { fake: { type: "boolean" }, goal: { type: "string" }, help: { type: "boolean", short: "h" } },
});
if (values.help || positionals.length > 1) {
  console.log(usage);
  process.exit(values.help ? 0 : 2);
}

// pnpm runs us from the package folder, so resolve paths against where the command was typed.
const cwd = process.env.INIT_CWD ?? process.cwd();
const rootEnv = resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const apiKey = process.env.ANTHROPIC_API_KEY ?? "";
if (!values.fake && !apiKey) {
  console.error("ANTHROPIC_API_KEY isn't set. Put it in .env at the repo root, or try --fake.");
  process.exit(2);
}
const client = values.fake ? createClient("fake", fakeClaude(FAKE_TURNS).fetch) : createClient(apiKey);
const model = modelFrom(process.env);
const framework = parseFramework(startupSuccess);
const seed = positionals[0] ? parsePack(JSON.parse(readFileSync(resolve(cwd, positionals[0]), "utf8"))) : undefined;
let state: ChatState = newChat(undefined, seed);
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
if (seed) console.log(`Starting from ${seed.items.length} pieces of evidence about ${seed.subject}.\n`);

let open = true;
rl.on("close", () => (open = false));
// Piped input can close before a slow turn comes back, and prompting a closed readline throws.
const prompt = () => open && rl.prompt();
rl.setPrompt("> ");
prompt();
// Iterating the lines (not rl.question) keeps piped input working: nothing typed ahead gets lost.
for await (const raw of rl) {
  const line = raw.trim();
  if (!line) {
    prompt();
    continue;
  }
  const [command, ...rest] = line.split(" ");
  const arg = rest.join(" ").trim();
  try {
    if (command === "/quit") break;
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
      const text = command === "/file" ? `Here's ${arg}:\n\n${readFileSync(resolve(cwd, arg), "utf8")}` : line;
      const result = await takeTurn(client, model, framework, state, text, precedents, goal);
      state = result.state;
      show(result.cited);
      const { followUp, why } = result.turn.next;
      console.log(`(Why this question${followUp ? `, rule ${followUp}` : ""}: ${why})\n`);
      if (result.turn.done) console.log("That's every question I had. /position for the ending, or keep talking.\n");
    }
  } catch (error) {
    console.error(`${error instanceof Error ? error.message : error}\n`);
  }
  prompt();
}
rl.close();
