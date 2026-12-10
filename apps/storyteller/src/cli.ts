import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { assess, parseFramework, parsePack } from "@day29/evidence";
import startupSuccess from "@day29/evidence/frameworks/startup-success.json" with { type: "json" };
import { fakeClaude } from "./fake-claude.ts";
import { createClient, modelFrom, tellStory } from "./index.ts";

const usage = `Usage: pnpm story <pack.json> [--fake] [--out pitch.md]

Reads an evidence pack and prints the pitch Claude tells from it.
  --fake   use a canned answer instead of calling Claude (no key needed)
  --out    write the pitch to a file instead of printing it`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { fake: { type: "boolean" }, out: { type: "string" }, help: { type: "boolean", short: "h" } },
});

if (values.help || positionals.length !== 1) {
  console.log(usage);
  process.exit(values.help ? 0 : 2);
}

// pnpm runs us from the package folder, so resolve paths against where the command was typed.
const cwd = process.env.INIT_CWD ?? process.cwd();
const rootEnv = resolve(import.meta.dirname, "../../../.env");
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const pack = parsePack(JSON.parse(readFileSync(resolve(cwd, positionals[0]!), "utf8")));
const apiKey = process.env.ANTHROPIC_API_KEY ?? "";
if (!values.fake && !apiKey) {
  console.error("ANTHROPIC_API_KEY isn't set. Put it in .env at the repo root, or try --fake.");
  process.exit(2);
}

const client = values.fake ? createClient("fake", fakeClaude().fetch) : createClient(apiKey);
const assessment = assess(parseFramework(startupSuccess), pack);
console.error(`Readiness ${Math.round(assessment.readiness * 100)}%, stage: ${assessment.stage}`);
const pitch = await tellStory(client, modelFrom(process.env), pack, assessment);

if (values.out) {
  writeFileSync(resolve(cwd, values.out), `${pitch}\n`);
  console.error(`Wrote ${values.out}`);
} else {
  console.log(pitch);
}
