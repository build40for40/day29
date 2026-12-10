import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { buildPack } from "@day29/evidence";
import { readRepos } from "./github.ts";
import { DAY_ONE, type FeedIdea, fromBuildDays, fromProblems, fromRepos, parseSiteHistory } from "./index.ts";

const usage = `Usage: pnpm collect [--days <path to the site's src/data/days.ts>] [--repos] [--out data/pack.json]

Builds the 40 for 40 evidence pack from data that's already public:
  the site's problems feed (what people submitted and paid for), and
  the site's list of build days (what shipped, and how fast), if you point --days at it, and
  the public day repos on GitHub (pace, review and size, first half against second), with --repos.
  --repos makes about 120 requests, so set GITHUB_TOKEN or GitHub will cut it off.
Only totals go in the pack. No names, no messages.`;

const { values } = parseArgs({
  options: { days: { type: "string" }, out: { type: "string" }, feed: { type: "string" }, repos: { type: "boolean" }, help: { type: "boolean", short: "h" } },
});
if (values.help) {
  console.log(usage);
  process.exit(0);
}

// pnpm runs us from the package folder, so resolve paths against where the command was typed.
const cwd = process.env.INIT_CWD ?? process.cwd();
const now = new Date();
const asOf = now.toISOString().slice(0, 10);
const feedUrl = values.feed ?? "https://build40for40.com/api/problems";

const response = await fetch(feedUrl);
if (!response.ok) {
  console.error(`Couldn't read ${feedUrl}: ${response.status}`);
  process.exit(1);
}
const feed = ((await response.json()) as { ideas: FeedIdea[] }).ideas;
const site = values.days ? parseSiteHistory(readFileSync(resolve(cwd, values.days), "utf8")) : { days: [], ideas: [] };
// The feed wins where a problem is in both, because it has payment times and steadier payer ids.
const ideas = [...site.ideas, ...feed];

// The repos that aren't a day's app: the website, the shared actions and the practice run before Day 1.
const NOT_A_DAY = ["site", "actions", "sheeply", "day40"];
let repos: ReturnType<typeof fromRepos> = [];
if (values.repos) {
  try {
    repos = fromRepos(await readRepos("build40for40", NOT_A_DAY, DAY_ONE, process.env.GITHUB_TOKEN), asOf);
  } catch (error) {
    console.error(`Skipped the repos: ${error instanceof Error ? error.message : error}`);
  }
}

const pack = buildPack("40 for 40", now, fromProblems(ideas, asOf), site.days.length ? fromBuildDays(site.days, asOf) : [], repos);
const out = resolve(cwd, values.out ?? "data/pack.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify(pack, null, 2)}\n`);
console.log(`Wrote ${pack.items.length} pieces of evidence to ${values.out ?? "data/pack.json"}`);
for (const item of pack.items) console.log(`  ${item.title}: ${item.value} ${item.unit}`);
if (!values.days) console.log("\nNo build days in this pack. Add --days <path to the site's src/data/days.ts> for apps shipped and build times.");
