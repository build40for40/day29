import { describe, expect, it } from "vitest";
import { groupLines } from "./paste.ts";

describe("paste", () => {
  it("keeps a pasted answer as one message, blank lines and all", () => {
    expect(groupLines(["The parts don't join up.", "Day 9: three websites.", "", "Day 12: two schedulers."])).toEqual(["The parts don't join up.\nDay 9: three websites.\n\nDay 12: two schedulers."]);
  });

  it("keeps a command on its own line apart from the answer", () => {
    expect(groupLines(["https://example.com", "/save data/teapot.json", "and one more thing"])).toEqual(["https://example.com", "/save data/teapot.json", "and one more thing"]);
  });

  it("drops lines that are only blank", () => {
    expect(groupLines(["", "  "])).toEqual([]);
  });

  it("treats a path that starts with a slash as an answer, not a command", () => {
    expect(groupLines(["/pricing is the page"])).toEqual(["/pricing is the page"]);
  });
});
