import { describe, it, expect, vi } from "vitest";
import { render } from "svelte/server";

vi.mock("$app/state", () => ({
  page: { url: new URL("https://zik.test/admin/chiffres") },
}));
const { default: Page } = await import("../+page.svelte");

const vision = {
  success: { value: 1185, previous: 900, series: Array(12).fill(3) },
  loyal: { value: 22, previous: 20, series: Array(12).fill(1) },
  paying: { value: 18, pro: 4, passes: 14 },
};
const data = (over = {}) => ({
  days: 30,
  vision,
  audience: null,
  actives: [],
  signups: [],
  traffic: [],
  mediums: [],
  sources: [],
  landings: [],
  cohorts: [],
  breakdown: [],
  ...over,
});
const texte = (d) =>
  render(Page, { props: { data: d } })
    .body.replace(/<!--[^]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

describe("Admin › Chiffres, les 3 chiffres de la vision", () => {
  it("remplace l'étoile polaire par les cibles validées", () => {
    const t = texte(data());
    expect(t).not.toContain("Étoile polaire");
    expect(t).toMatch(/Cible 1\s200 · encore 15/);
    expect(t).toContain("Cible 30 · encore 8");
    expect(t).toContain("Cible 25 · encore 7");
  });

  it("sur 90 jours, aucune cible inventée", () => {
    const t = texte(data({ days: 90 }));
    expect(t).toContain("Soirées réussies");
    expect(t).not.toContain("Cible");
  });

  it("base injoignable : la page reste debout sans les 3 chiffres", () => {
    const t = texte(data({ vision: null }));
    expect(t).not.toContain("Soirées réussies");
    expect(t).toContain("Chiffres");
  });
});
