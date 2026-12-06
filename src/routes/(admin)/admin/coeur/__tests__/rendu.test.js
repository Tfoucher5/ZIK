import { describe, it, expect, vi } from "vitest";
import { render } from "svelte/server";

vi.mock("$app/navigation", () => ({ invalidateAll: vi.fn() }));
vi.mock("$app/state", () => ({
  page: { url: new URL("http://x/admin/coeur") },
}));
const { default: Page } = await import("../+page.svelte");

const texte = (data) =>
  render(Page, { props: { data } })
    .body.replace(/<!--[^]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#39;/g, "'");

describe("Admin › Cœur, rendu", () => {
  it("sans salon ouvert, le dit une seule fois", () => {
    const t = texte({ salons: [], heart: null, gone: null });
    expect(t.match(/Aucun salon ouvert/g)).toHaveLength(1);
  });

  it("salon fermé entre-temps : renvoie vers Appels", () => {
    const t = texte({ salons: [], heart: null, gone: "K7M2QX" });
    expect(t).toContain("Le salon K7M2QX n'est plus ouvert");
  });
});
