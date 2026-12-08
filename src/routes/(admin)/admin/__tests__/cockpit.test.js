import { describe, it, expect, vi } from "vitest";
import { render } from "svelte/server";

vi.mock("$app/navigation", () => ({ invalidateAll: vi.fn() }));
const { default: Page } = await import("../+page.svelte");

const NOW = Date.parse("2026-12-06T20:00:00Z");
const base = (over = {}) => ({
  days: 7,
  now: NOW,
  todo: [],
  salons: [],
  live: { players: 0, salons: 0, rooms: 0, calls: 0 },
  services: [{ key: "site", label: "Site", level: "ok" }],
  stats: {
    vision: {
      success: { value: 41, previous: 35, series: Array(12).fill(3) },
      loyal: { value: 17, previous: 19, series: Array(12).fill(1) },
      paying: { value: 9, pro: 3, passes: 6 },
    },
    funnel: {
      steps: [
        { key: "creee", label: "Soirée créée", n: 10 },
        { key: "musique", label: "1re musique lancée", n: 8 },
      ],
      firstMusicMs: 94000,
      qrJoinMs: null,
      errorScreens: 0,
    },
    heat: Array.from({ length: 7 }, () => Array(24).fill(0)),
    calm: { at: NOW + 13 * 3600_000, from: 9, to: 12 },
  },
  ...over,
});
const texte = (data) =>
  render(Page, { props: { data } })
    .body.replace(/<!--[^]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ");

describe("Admin › Cockpit, rendu", () => {
  it("calme : le dit, et ouvre la mise en prod", () => {
    const t = texte(base());
    expect(t).toContain("Calme plat");
    expect(t).toContain("Rien ne t'attend");
    expect(t).toContain(
      "Aucune partie en cours : la mise en prod est possible",
    );
    expect(t).toContain("Prochain créneau calme : demain 9 h – 12 h");
  });

  it("montre les 3 chiffres et leur écart", () => {
    const t = texte(base());
    expect(t).toMatch(/Soirées réussies 41 ▲ \+6/);
    expect(t).toMatch(/Organisateurs fidèles 17 ▼ −2/);
    expect(t).toContain("6 Pass 24 h · 3 abonnés Pro");
    expect(t).toContain("1 min 34");
  });

  it("cibles choisies par Théo, sur 7 et 30 jours", () => {
    const t7 = texte(base());
    expect(t7).toContain("Cible 280 · encore 239");
    expect(t7).toContain("Cible 10 atteinte");
    expect(t7).toContain("Cible 6 atteinte");
    const t30 = texte(base({ days: 30 }));
    expect(t30).toContain("Cible 1 200 · encore 1 159");
    expect(t30).toContain("Cible 30 · encore 13");
    expect(t30).toContain("Cible 25 · encore 16");
  });

  it("soirée qui appelle : en tête, et pas de mise en prod", () => {
    const t = texte(
      base({
        salons: [
          {
            code: "K7P2QX",
            pro: true,
            phase: "round",
            round: 3,
            rounds: 10,
            players: 40,
            phones: 38,
            calling: true,
          },
        ],
        live: { players: 40, salons: 1, rooms: 0, calls: 1 },
        todo: [
          {
            key: "calls",
            tone: "bad",
            label: "1 salon appelle un admin",
            action: "Répondre",
            href: "/admin/salons",
          },
        ],
      }),
    );
    expect(t).toContain("1 soirée tourne");
    expect(t).toContain("Appelle");
    expect(t).toContain("1 en attente");
    expect(t).toContain("pas de mise en prod maintenant");
    expect(t).not.toContain("la mise en prod est possible");
  });

  it("partie en cours sans téléphone connecté, ou room en ligne : pas de mise en prod", () => {
    const salon = {
      code: "B4NM8W",
      pro: false,
      phase: "round",
      round: 2,
      rounds: 10,
      players: 6,
      phones: 0,
      calling: false,
    };
    expect(texte(base({ salons: [salon] }))).toContain(
      "pas de mise en prod maintenant",
    );
    expect(
      texte(base({ live: { players: 3, salons: 0, rooms: 1, calls: 0 } })),
    ).toContain("pas de mise en prod maintenant");
  });

  it("chiffres illisibles : le direct reste, sans planter", () => {
    const t = texte(base({ stats: null }));
    expect(t).toContain("Chiffres indisponibles");
    expect(t).toContain("À toi de jouer");
  });

  it("une mini-TV ouvre la fiche du salon", () => {
    const html = render(Page, {
      props: {
        data: base({
          salons: [
            {
              code: "K7P2QX",
              pro: true,
              phase: "round",
              round: 3,
              rounds: 10,
              players: 40,
              phones: 38,
              calling: false,
            },
          ],
          live: { players: 40, salons: 1, rooms: 0, calls: 0 },
        }),
      },
    }).body;
    expect(html).toContain('href="/admin/salons?code=K7P2QX"');
  });
});
