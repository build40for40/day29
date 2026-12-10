import { describe, expect, it } from "vitest";
import startupSuccess from "../frameworks/startup-success.json" with { type: "json" };
import fakePack from "../fixtures/fake-pack.json" with { type: "json" };
import { assess, buildPack, parseFramework, parsePack, type EvidenceItem, type Framework } from "./index.ts";

const framework: Framework = parseFramework({
  name: "Test",
  version: "1",
  dimensions: [
    { id: "speed", name: "Speed", question: "Fast?", answeredBy: { tags: ["velocity"] }, target: 2, weight: 1, ask: "Show us speed." },
    { id: "money", name: "Money", question: "Paid?", answeredBy: { kinds: ["benchmark"] }, target: 1, weight: 3, ask: "Show us money." },
  ],
});

const item = (id: string, extra: Partial<EvidenceItem>): EvidenceItem => ({
  id,
  side: "internal",
  source: "test",
  kind: "metric",
  title: id,
  tags: [],
  dimensions: [],
  ...extra,
});

describe("assess", () => {
  it("starts in explore and asks for the most valuable thing first", () => {
    const result = assess(framework, buildPack("Empty", new Date(0)));
    expect(result.readiness).toBe(0);
    expect(result.stage).toBe("explore");
    expect(result.nextAsks.map((a) => a.dimension)).toEqual(["money", "speed"]);
  });

  it("moves through the stages as data comes in", () => {
    const some = buildPack("Some", new Date(0), [item("a", { tags: ["velocity"] })]);
    expect(assess(framework, some).stage).toBe("explore");

    const more = buildPack("More", new Date(0), [item("a", { tags: ["velocity"] }), item("b", { kind: "benchmark" })]);
    const result = assess(framework, more);
    expect(result.readiness).toBe(0.88);
    expect(result.stage).toBe("commit");
    expect(result.nextAsks).toEqual([{ dimension: "speed", ask: "Show us speed.", gain: 0.13 }]);
  });

  it("counts explicit dimensions and flags evidence that answers nothing", () => {
    const pack = buildPack("Mixed", new Date(0), [item("tagged", { dimensions: ["speed"] }), item("stray", {})]);
    const result = assess(framework, pack);
    expect(result.dimensions[0]?.evidence).toEqual(["tagged"]);
    expect(result.unmatched).toEqual(["stray"]);
  });

  it("reads the fake pack against the draft framework", () => {
    const result = assess(parseFramework(startupSuccess), parsePack(fakePack));
    expect(result.stage).toBe("explore");
    expect(result.nextAsks).toHaveLength(3);
  });
});
