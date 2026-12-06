import { describe, it, expect, vi } from "vitest";
import { render } from "svelte/server";

vi.mock("$app/navigation", () => ({
  invalidateAll: vi.fn(),
  replaceState: vi.fn(),
}));
vi.mock("$app/forms", () => ({ enhance: () => ({}) }));
vi.mock("$app/state", () => ({
  page: {
    url: new URL("http://x/admin/salons"),
    route: { id: "/(admin)/admin/salons" },
  },
}));
const { default: Page } = await import("../+page.svelte");

const host = (i) => ({
  id: `h${i}`,
  username: `Hote${i}`,
  games: 2,
  max: 6,
  last: Date.now(),
});
const data = (over = {}) => ({
  live: [],
  hosts: [],
  videoIssues: 0,
  month: { games: 3, avgPlayers: 4.5, limitHits: 0, guests: 1 },
  ...over,
});
const texte = (d) =>
  render(Page, { props: { data: d, form: null } })
    .body.replace(/<!--[^]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ");

const enCours = (code, support = null) => ({
  code,
  pro: false,
  phase: "lobby",
  round: 0,
  rounds: 5,
  players: 2,
  roster: [],
  settings: { roundDuration: 30 },
  hostConnected: true,
  support,
});

describe("/admin/salons", () => {
  it("8 hôtes ou moins : pas de bouton", () => {
    const t = texte(
      data({ hosts: Array.from({ length: 8 }, (_, i) => host(i)) }),
    );
    expect(t).toContain("Hote7");
    expect(t).not.toContain("autres hôtes");
  });

  it("au-delà de 8 : coupe et compte les autres", () => {
    const t = texte(
      data({ hosts: Array.from({ length: 11 }, (_, i) => host(i)) }),
    );
    expect(t).toContain("Hote7");
    expect(t).not.toContain("Hote8");
    expect(t).toContain("Voir les 3 autres hôtes");
  });

  it("rien en cours : pas d'étiquette « 0 ouverte »", () => {
    const t = texte(data());
    expect(t).toContain("Aucune soirée en cours");
    expect(t).not.toContain("ouverte");
    expect(t).not.toContain("appel");
  });

  it("étiquettes d'en-tête : ouvertes et appels", () => {
    const t = texte(
      data({
        live: [
          enCours("AAAAAA", {
            open: true,
            requestedAt: Date.now(),
            messages: [],
          }),
          enCours("BBBBBB", { open: true, requestedAt: null, messages: [] }),
        ],
      }),
    );
    expect(t).toContain("2 ouvertes");
    expect(t).toContain("1 appel à l'aide");
  });
});
