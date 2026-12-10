import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { assess, parseFramework, parsePack } from "./index.ts";

const usage = `Usage: pnpm assess <pack.json> [--framework framework.json] [--json]

Scores an evidence pack against the success framework and says what to ask for next.
  --framework  defaults to packages/evidence/frameworks/startup-success.json
  --json       print the assessment as JSON, for the pitch brain or the storyteller`;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { framework: { type: "string" }, json: { type: "boolean" }, help: { type: "boolean", short: "h" } },
});

if (values.help || positionals.length !== 1) {
  console.log(usage);
  process.exit(values.help ? 0 : 2);
}

const cwd = process.env.INIT_CWD ?? process.cwd();
const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const frameworkPath = values.framework
  ? resolve(cwd, values.framework)
  : resolve(import.meta.dirname, "../frameworks/startup-success.json");

const result = assess(parseFramework(read(frameworkPath)), parsePack(read(resolve(cwd, positionals[0]!))));

if (values.json) {
  console.log(JSON.stringify(result, null, 2));
  process.exit(0);
}

const pct = (n: number) => `${Math.round(n * 100)}%`;
const mark = { missing: "✗", thin: "~", solid: "✓" } as const;
console.log(`${result.subject} against ${result.framework}`);
console.log(`Readiness ${pct(result.readiness)}, stage: ${result.stage}\n`);
for (const d of result.dimensions) {
  console.log(`${mark[d.status]} ${d.name.padEnd(20)} ${pct(d.coverage).padStart(4)}  ${d.evidence.join(", ") || "nothing yet"}`);
}
console.log("\nAsk next:");
result.nextAsks.forEach((a, i) => console.log(`${i + 1}. ${a.ask}`));
if (result.unmatched.length) console.log(`\nAnswers no dimension yet: ${result.unmatched.join(", ")}`);
