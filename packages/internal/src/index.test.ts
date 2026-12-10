import { EvidenceItem } from "@day29/evidence";
import { describe, expect, it } from "vitest";
import { fromApps, fromWhatsAppExport } from "./index.ts";

describe("fromApps", () => {
  it("counts apps and works out the pace", () => {
    const apps = Array.from({ length: 10 }, (_, i) => ({ day: i + 1, name: `Fake app ${i + 1}` }));
    const [shipped, perDay] = fromApps(apps, "2026-11-11");
    expect(shipped?.value).toBe(10);
    expect(perDay?.value).toBe(1);
  });
});

describe("fromWhatsAppExport", () => {
  const fakeExport = [
    "[09/12/2026, 09:14:03] Teapot Fan: morning all",
    "[10/12/2026, 09:15:00] Kettle Person: who has the deal room key",
    "it spans two lines",
    "10/12/2026, 10:01 - Teapot Fan: not me",
  ].join("\n");

  it("counts messages per day and keeps no names or text", () => {
    const items = fromWhatsAppExport(fakeExport);
    expect(items.map((i) => [i.date, i.value])).toEqual([
      ["2026-12-09", 1],
      ["2026-12-10", 2],
    ]);
    const json = JSON.stringify(items);
    expect(json).not.toMatch(/Teapot|Kettle|deal room/);
    for (const item of items) EvidenceItem.parse(item);
  });
});
