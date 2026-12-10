import { parseFramework } from "@day29/evidence";
import startupSuccess from "@day29/evidence/frameworks/startup-success.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { newChat } from "./chat.ts";
import { ideasInput, ideasPrompt, rankPrompt } from "./ideas.ts";

const framework = parseFramework(startupSuccess);

describe("ideas", () => {
  it("puts the skill's own words in the instructions", () => {
    const prompt = ideasPrompt({ skill: "THE METHOD", card: "THE CARD", lines: "THE TESTS" }, 5);
    expect(prompt).toContain("THE METHOD");
    expect(prompt).toContain("THE CARD");
    expect(prompt).toContain("THE TESTS");
    expect(prompt).toContain("exactly 5 ideas");
  });

  it("hands over the evidence and the founder's words, without pages or the state block", () => {
    const state = {
      ...newChat("Teapot Labs"),
      items: [{ id: "chat:1-buyers", side: "internal" as const, source: "chat", kind: "metric" as const, title: "Buyers last month", value: 12, date: "2026-12-10", dimensions: ["pull"] }],
      history: [
        { role: "user" as const, content: 'A teapot that texts you.\n\n<page url="https://example.com">lots of page text</page>\n\n<state>{"x":1}</state>' },
        { role: "assistant" as const, content: "Who is it for?" },
      ],
    };
    const input = ideasInput(framework, state);
    expect(input).toContain("chat:1-buyers");
    expect(input).toContain("A teapot that texts you.");
    expect(input).not.toContain("lots of page text");
    expect(input).not.toContain('{"x":1}');
    expect(input).not.toContain("Who is it for?");
  });

  it("scores against the team's own criteria when it's given them", () => {
    expect(ideasPrompt({ skill: "S", card: "C", lines: "L", criteria: "THE BAR" }, 5)).toContain("THE BAR");
    expect(ideasPrompt({ skill: "S", card: "C", lines: "L" }, 5)).not.toContain("<criteria>");
  });

  it("ranks the founder's own ideas without adding new ones", () => {
    const prompt = rankPrompt({ skill: "THE METHOD", card: "C", lines: "L" });
    expect(prompt).toContain("THE METHOD");
    expect(prompt).toContain("Do not invent new ones");
  });
});
