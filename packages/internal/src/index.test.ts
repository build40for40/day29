import { EvidenceItem } from "@day29/evidence";
import { describe, expect, it } from "vitest";
import { fromApps, fromBuildDays, fromProblems, fromRepos, fromWhatsAppExport, parseSiteHistory } from "./index.ts";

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

describe("fromProblems", () => {
  const ideas = [
    { id: "a", owner: "Teapot Fan", sponsors: [{ name: "Teapot Fan", amount: 40, group: "g1" }, { name: "Kettle Person", amount: 10, group: "g2" }], paid: [{ at: "2026-11-02T10:00:00Z", amount: 40 }, { at: "2026-11-10T10:00:00Z", amount: 10 }] },
    { id: "b", owner: "Mug Owner", sponsors: [{ name: "Kettle Person", amount: 20, group: "g2" }], paid: [{ at: "2026-11-11T10:00:00Z", amount: 20 }] },
    { id: "c", owner: "Mug Owner" },
    { id: "a", owner: "Teapot Fan", sponsors: [{ name: "Teapot Fan", amount: 40, group: "g1" }, { name: "Kettle Person", amount: 10, group: "g2" }], paid: [{ at: "2026-11-02T10:00:00Z", amount: 40 }, { at: "2026-11-10T10:00:00Z", amount: 10 }] },
  ];

  it("counts problems, money and repeat payers, and keeps no names", () => {
    const items = fromProblems(ideas, "2026-11-12");
    const value = (id: string) => items.find((item) => item.id === `internal:${id}`)?.value;
    expect(value("problems-submitted")).toBe(3);
    expect(value("problems-paid-for")).toBe(2);
    expect(value("raised")).toBe(70);
    expect(value("people-who-paid")).toBe(2);
    expect(value("repeat-payers")).toBe(1);
    expect(value("paid-by-someone-else")).toBe(2);
    expect(value("median-payment")).toBe(20);
    expect(value("raised-week-1")).toBe(40);
    expect(value("raised-week-2")).toBe(30);
    expect(JSON.stringify(items)).not.toMatch(/Teapot|Kettle|Mug|g1|g2/);
    for (const item of items) EvidenceItem.parse(item);
  });
});

describe("parseSiteHistory and fromBuildDays", () => {
  const source = `export const history: Record<number, ShippedIdea> = {
  1: {
    id: "fake-1",
    owner: "Teapot Fan",
    sponsors: [{ name: "Teapot Fan", amount: 104 }],
    buildTime: "4:40:00",
    appUrl: "https://example.com/teapot/",
  },
  2: {
    id: "fake-2",
    owner: "Mug Owner",
    sponsors: [],
    buildTime: "6:40:00",
    appUrl: "https://example.com/mug/",
    wrecked: true,
  },
};`;

  it("reads the days and turns them into speed evidence", () => {
    const { days, ideas } = parseSiteHistory(source);
    expect(days).toEqual([
      { day: 1, name: "teapot", link: "https://example.com/teapot/", buildTime: "4:40:00" },
      { day: 2, name: "mug", link: "https://example.com/mug/", wrecked: true, buildTime: "6:40:00" },
    ]);
    expect(ideas[0]?.sponsors).toEqual([{ name: "Teapot Fan", amount: 104 }]);
    const items = fromBuildDays(days, "2026-11-03");
    const value = (id: string) => items.find((item) => item.id === `internal:${id}`)?.value;
    expect(value("apps-shipped")).toBe(1);
    expect(value("days-shipwrecked")).toBe(1);
    expect(value("build-days")).toBe(2);
    expect(value("shipped-per-build-day")).toBe(50);
    expect(value("apps-per-day")).toBeUndefined();
    expect(value("median-build-time")).toBe(280);
  });
});

describe("fromRepos", () => {
  const day = (n: number, landed: number, viaPr: number, packages: number, bytes: number) => ({ created: `2026-11-${String(n + 1).padStart(2, "0")}`, landed, viaPr, packages, bytes });
  const fake = [day(1, 30, 10, 1, 200_000), day(2, 40, 10, 1, 300_000), day(3, 20, 18, 4, 250_000), day(4, 30, 27, 6, 9_000_000)];

  it("sets the first half of the build days against the second", () => {
    const items = fromRepos(fake, "2026-12-10");
    for (const item of items) expect(() => EvidenceItem.parse({ tags: [], dimensions: [], ...item })).not.toThrow();
    const byId = Object.fromEntries(items.map((item) => [item.id, item]));
    expect(byId["internal:repos-measured"]?.value).toBe(4);
    expect(byId["internal:changes-landed-per-day"]?.value).toBe(25);
    expect(byId["internal:changes-landed-per-day"]?.text).toContain("35 changes across the first 2 build days");
    expect(byId["internal:changes-through-review"]?.value).toBe(90);
    expect(byId["internal:packages-per-repo"]?.value).toBe(5);
  });

  it("leaves out repos from before Day 1 and says nothing on too few days", () => {
    expect(fromRepos([{ created: "2026-10-28", landed: 5, viaPr: 0, packages: 1, bytes: 1 }, ...fake.slice(0, 2)], "2026-12-10")).toEqual([]);
  });
});
