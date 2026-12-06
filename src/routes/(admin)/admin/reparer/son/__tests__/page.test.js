import { describe, it, expect, vi } from "vitest";
import { render } from "svelte/server";

vi.mock("$app/navigation", () => ({ invalidateAll: vi.fn() }));
vi.mock("$app/state", () => ({
  page: {
    url: new URL("http://x/admin/reparer/son"),
    route: { id: "/(admin)/admin/reparer/son" },
  },
}));
const { default: Page } = await import("../+page.svelte");

const track = (i) => ({
  id: `t${i}`,
  title: `Titre ${i}`,
  artist: "JuL",
  issues: [],
  candidates: [],
});
const h1 = (data) =>
  /<h1[^>]*>([^<]*)<\/h1>/.exec(render(Page, { props: { data } }).body)?.[1];
const counts = { reported: 12, nosound: 48, sure: 31 };

describe("/admin/reparer/son, titre", () => {
  it("dit ce qui reste dans la file choisie", () => {
    const tracks = Array.from({ length: 12 }, (_, i) => track(i));
    expect(h1({ file: "reported", counts, tracks })).toBe(
      "12 titres à remettre en état",
    );
    expect(h1({ file: "sure", counts, tracks })).toBe("31 sons à confirmer");
  });

  it("file vide : rien à reprendre", () => {
    expect(h1({ file: "reported", counts, tracks: [] })).toBe(
      "Rien à reprendre ici",
    );
  });

  it("chargement raté : titre neutre, pas « rien à reprendre »", () => {
    expect(
      h1({
        file: "reported",
        counts: { reported: 0, nosound: 0, sure: 0 },
        tracks: [],
        error: "boom",
      }),
    ).toBe("Choisir le son");
  });
});
