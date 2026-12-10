import { parseFramework } from "@day29/evidence";
import startupSuccess from "@day29/evidence/frameworks/startup-success.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { board, cite, newChat, openDimensions, packFrom, position, takeTurn } from "./chat.ts";
import { FAKE_TURNS, fakeClaude } from "./fake-claude.ts";
import { createClient } from "./index.ts";

const framework = parseFramework(startupSuccess);
const MODEL = "claude-sonnet-5-5";

describe("cite", () => {
  it("numbers sources from the index and drops ones it doesn't know", () => {
    const cited = cite(framework, "Grow 5 to 7% a week [PG-growth]. Retention first [L-retention], again [PG-growth]. Trust me [PG-madeup].");
    expect(cited.text).toBe("Grow 5 to 7% a week [1]. Retention first [2], again [1]. Trust me.");
    expect(cited.sources.map((source) => source.id)).toEqual(["PG-growth", "L-retention"]);
    expect(cited.unknown).toEqual(["PG-madeup"]);
  });
});

describe("openDimensions", () => {
  it("only asks about the bet at the idea stage, and unknowns before weak scores", () => {
    const state = { ...newChat(), scores: { team: { score: 0, why: "" }, "founder-fit": { score: 3, why: "" } } };
    const open = openDimensions(framework, state);
    expect(open.map((d) => d.id)).not.toContain("retention");
    expect(open.map((d) => d.id)).not.toContain("founder-fit");
    expect(open.at(-1)?.id).toBe("team");
    expect(openDimensions(framework, { ...state, stage: "scaling" }).map((d) => d.id)).toContain("moat");
  });
});

describe("takeTurn", () => {
  it("folds evidence, scores and the stage into the state, and cites its sources", async () => {
    const fake = fakeClaude(FAKE_TURNS);
    const client = createClient("fake", fake.fetch);
    const first = await takeTurn(client, MODEL, framework, newChat(), "We make a smart teapot.");
    expect(first.state.subject).toBe("Teapot Labs (fake)");
    expect(first.state.stage).toBe("pre-fit");
    expect(first.cited.sources.map((source) => source.id)).toEqual(["L-retention", "PG-startupideas"]);
    expect(fake.requests[0]?.messages.at(-1).content).toContain('"stage":null');

    const second = await takeTurn(client, MODEL, framework, first.state, "Ada, Grace and Alan would miss it.");
    expect(second.turn.done).toBe(true);
    expect(second.state.scores.pull?.score).toBe(1);
    expect(board(framework, second.state)).toEqual({ bet: { score: 1, max: 3, notYet: 6 }, proof: { score: 1, max: 3, notYet: 6 } });
    expect(packFrom(second.state, new Date(0)).items.map((item) => item.id)).toEqual(["chat:1-what-they-re-building", "chat:2-three-people-who-d-miss-it"]);
    expect(fake.requests[1]?.messages).toHaveLength(3);

    const ending = await position(client, MODEL, framework, second.state);
    expect(ending.text).toMatch(/^# \[fake\]/);
    expect(fake.requests[2]?.messages.at(-1).content).toContain("April Dunford");
  });
});
