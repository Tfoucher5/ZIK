import { describe, it, expect } from "vitest";
import { render } from "svelte/server";
import ArchiveDay from "../ArchiveDay.svelte";

describe("ArchiveDay", () => {
  it("écrit les hauteurs d'onde avec deux décimales au plus", () => {
    const { body } = render(ArchiveDay, {
      props: { day: { date: "2026-11-20", dayNumber: 120 }, done: null },
    });
    const heights = [...body.matchAll(/--h:([^;"]+)/g)].map((m) => m[1]);
    expect(heights).toHaveLength(72);
    for (const h of heights) expect(h).toMatch(/^[01]\.\d{2}$/);
  });
});
