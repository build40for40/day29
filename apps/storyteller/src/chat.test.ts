import { parseFramework } from "@day29/evidence";
import startupSuccess from "@day29/evidence/frameworks/startup-success.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { board, cite, compareIdeas, followUpRun, MAX_FOLLOW_UPS, newChat, openDimensions, packFrom, position, systemPrompt, takeTurn } from "./chat.ts";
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
    // The question came from the answer: the rule that fired is recorded, and the request offered the rules.
    expect(first.state.asked).toEqual([expect.objectContaining({ dimension: "pull", followUp: "broad-group" })]);
    expect(fake.requests[1]?.messages.at(-1).content).toContain('"mayFollowUp":true');
    expect(fake.requests[1]?.messages.at(-1).content).toContain('"followUp":"broad-group"');
    // Two follow-ups in a row on one dimension, so the next turn has to move on.
    expect(followUpRun(second.state)).toBe(MAX_FOLLOW_UPS);
    expect(second.state.scores.pull?.score).toBe(1);
    expect(board(framework, second.state)).toEqual({ bet: { score: 1, max: 3, notYet: 6 }, proof: { score: 1, max: 3, notYet: 6 } });
    expect(packFrom(second.state, new Date(0)).items.map((item) => item.id)).toEqual(["chat:1-what-they-re-building", "chat:2-three-people-who-d-miss-it"]);
    expect(fake.requests[1]?.messages).toHaveLength(3);

    const ending = await position(client, MODEL, framework, second.state);
    expect(ending.text).toMatch(/^# \[fake\]/);
    expect(fake.requests[2]?.messages.at(-1).content).toContain("April Dunford");
  });
});

describe("follow-ups", () => {
  it("puts the sources' own if-this-ask-that rules in front of Claude", () => {
    const prompt = systemPrompt(framework);
    expect(prompt).toContain('"id": "growth-no-retention"');
    expect(prompt).toContain("read their last answer against the framework's");
    expect(framework.followUps.length).toBeGreaterThan(20);
  });

  it("stops counting a run when the topic changes or the question fills a gap", () => {
    const ask = (dimension: string, followUp: string | null) => ({ dimension, followUp, why: "" });
    expect(followUpRun({ ...newChat(), asked: [ask("pull", "broad-group"), ask("pricing", "people-pay")] })).toBe(1);
    expect(followUpRun({ ...newChat(), asked: [ask("pull", "broad-group"), ask("team", null)] })).toBe(0);
  });
});

describe("precedents", () => {
  const teapot = { id: "teapot-co", company: "Teapot Co (fake)", year: 2009, stage: "seed", line: "The kettle that texts", status: "retold" };

  it("cites a precedent next to a source and says when the story is retold", () => {
    const cited = cite(framework, "They began small [case:teapot-co], as PG advises [PG-ds]. Not this one [case:made-up].", [teapot]);
    expect(cited.text).toBe("They began small [1], as PG advises [2]. Not this one.");
    expect(cited.footnotes[0]).toBe('[1] Precedent: Teapot Co (fake) (2009, seed), "The kettle that texts", retold');
    expect(cited.unknown).toEqual(["case:made-up"]);
  });

  it("gives Claude the goal and the precedents, and asks for the application section at the end", async () => {
    const fake = fakeClaude(FAKE_TURNS);
    const client = createClient("fake", fake.fetch);
    const { state } = await takeTurn(client, MODEL, framework, newChat(), "We make a smart teapot.", [teapot]);
    expect(fake.requests[0]?.system[0].text).toContain("Get into Y Combinator");
    expect(fake.requests[0]?.system[0].text).toContain('"id": "teapot-co"');
    await position(client, MODEL, framework, state, [teapot]);
    expect(fake.requests[1]?.messages.at(-1).content).toContain("For the application");
  });
});

describe("ideas inside a project", () => {
  it("keeps the idea's name, tells Claude it's one idea among many and ranks ideas by proof", async () => {
    const fake = fakeClaude(FAKE_TURNS);
    const { state } = await takeTurn(createClient("fake", fake.fetch), MODEL, framework, newChat("Kettle (fake)", undefined, "Teapot Labs (fake)"), "It boils.");
    expect(state.subject).toBe("Kettle (fake)");
    expect(fake.requests[0]?.messages.at(-1).content).toContain('"partOf":"Teapot Labs (fake)"');

    const proven = { ...newChat("Proven (fake)"), scores: { pull: { score: 3, why: "" } } };
    const hunch = { ...newChat("Hunch (fake)"), scores: { "contrarian-belief": { score: 3, why: "" } } };
    expect(compareIdeas(framework, [hunch, state, proven]).map((row) => row.subject)).toEqual(["Proven (fake)", "Hunch (fake)", "Kettle (fake)"]);
  });
});

describe("the application", () => {
  it("lays the draft out as YC's questions, in the form's order", async () => {
    const { application, YC_QUESTIONS } = await import("./chat.ts");
    const blank = { answer: " We don't know yet. ", missing: " who the 12 buyers are " };
    const answers = Object.fromEntries(YC_QUESTIONS.map(([key]) => [key, blank]));
    const form = application({ ...answers, make: { answer: "A teapot that texts you.", missing: "" }, line: "Tea that turns up.", theyllAsk: [], goAndGet: [], otherWays: [], reasoning: "" } as never);
    expect(form).toHaveLength(10);
    expect(form[0]).toEqual({ question: "What is your company going to make?", answer: "A teapot that texts you.", missing: "" });
    expect(form[1]?.missing).toBe("who the 12 buyers are");
  });
});
