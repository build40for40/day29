import { EvidenceItem } from "@day29/evidence";
import { describe, expect, it } from "vitest";
import { fromBenchmarks } from "./index.ts";

describe("fromBenchmarks", () => {
  it("turns sourced benchmarks into valid evidence", () => {
    const items = fromBenchmarks([
      {
        slug: "fake-margin",
        title: "Made-up gross margin",
        value: 70,
        unit: "%",
        link: "https://example.com/fake-benchmark",
        tags: ["fake"],
      },
    ]);
    expect(items[0]?.id).toBe("external:benchmark-fake-margin");
    for (const item of items) EvidenceItem.parse(item);
  });
});
