import { parsePack } from "@day29/evidence";
import fakePack from "@day29/evidence/fixtures/fake-pack.json" with { type: "json" };
import { describe, expect, it } from "vitest";
import { fakeClaude } from "./fake-claude.ts";
import { createClient, tellStory } from "./index.ts";

describe("tellStory", () => {
  it("sends the whole pack to Claude and returns the pitch", async () => {
    const fake = fakeClaude();
    const pitch = await tellStory(createClient("fake", fake.fetch), "claude-sonnet-5-5", parsePack(fakePack));
    expect(pitch).toMatch(/^# \[fake\]/);
    expect(fake.requests[0]?.messages[0].content).toContain("internal:apps-shipped");
  });
});
