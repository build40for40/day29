import { describe, expect, it } from "vitest";
import fakePack from "../fixtures/fake-pack.json" with { type: "json" };
import { buildPack, parsePack, type EvidenceInput } from "./index.ts";

describe("parsePack", () => {
  it("accepts the fake fixture", () => {
    expect(parsePack(fakePack).items).toHaveLength(4);
  });

  it("explains what's wrong with a bad pack", () => {
    expect(() => parsePack({ subject: "", items: [{}] })).toThrow(/Not a valid evidence pack/);
  });
});

describe("buildPack", () => {
  const item = (id: string, title: string): EvidenceInput => ({
    id,
    side: "internal",
    source: "test",
    kind: "metric",
    title,
    tags: [],
  });

  it("merges sources, sorts by id and lets later items win", () => {
    const pack = buildPack("Test", new Date("2026-12-10T09:00:00Z"), [item("b", "old"), item("a", "A")], [item("b", "new")]);
    expect(pack.items.map((i) => [i.id, i.title])).toEqual([
      ["a", "A"],
      ["b", "new"],
    ]);
    expect(pack.generatedAt).toBe("2026-12-10T09:00:00.000Z");
  });
});
