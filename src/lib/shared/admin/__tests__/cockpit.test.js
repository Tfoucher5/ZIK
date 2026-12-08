import { describe, it, expect } from "vitest";
import {
  parisParts,
  isSuccess,
  loyalHosts,
  visionFromGames,
  payingClients,
  median,
  funnelFromEvents,
  playHeat,
  calmSlot,
  goalProgress,
  WEEKS,
} from "../cockpit.js";

const DAY = 24 * 3600_000;
const NOW = Date.parse("2026-12-06T20:00:00Z"); // dimanche 21 h à Paris
const at = (daysAgo, h = 20) =>
  new Date(NOW - daysAgo * DAY + (h - 20) * 3600_000).toISOString();
const game = (daysAgo, extra = {}) => ({
  started_at: at(daysAgo),
  ended_at: at(daysAgo),
  player_count: 3,
  host_id: "h1",
  ...extra,
});

describe("parisParts", () => {
  it("donne le jour (lundi = 0) et l'heure à Paris", () => {
    expect(parisParts(NOW)).toEqual({ dow: 6, hour: 21, day: "2026-12-06" });
    expect(parisParts(Date.parse("2026-07-06T22:30:00Z"))).toMatchObject({
      dow: 1,
      hour: 0,
    });
  });
});

describe("isSuccess", () => {
  it("finie à 2 joueurs ou plus seulement", () => {
    expect(isSuccess(game(0))).toBe(true);
    expect(isSuccess(game(0, { player_count: 1 }))).toBe(false);
    expect(isSuccess(game(0, { ended_at: null }))).toBe(false);
  });
});

describe("loyalHosts", () => {
  it("compte un hôte qui rejoue un autre jour sous 30 jours", () => {
    const games = [
      game(2),
      game(20),
      game(1, { host_id: "h2" }),
      game(1, { host_id: null }),
    ];
    expect(loyalHosts(games, NOW - 7 * DAY, NOW)).toBe(1);
  });
  it("23 h 30 puis 0 h 15 : une seule soirée, pas un organisateur fidèle", () => {
    const games = [
      game(0, { started_at: "2026-12-05T22:30:00Z" }),
      game(0, { started_at: "2026-12-05T23:15:00Z" }),
    ];
    expect(loyalHosts(games, NOW - 7 * DAY, NOW)).toBe(0);
  });
  it("ignore deux parties le même jour et une soirée trop ancienne", () => {
    const games = [
      game(2),
      game(2),
      game(3, { host_id: "h2" }),
      game(40, { host_id: "h2" }),
    ];
    expect(loyalHosts(games, NOW - 7 * DAY, NOW)).toBe(0);
  });
});

describe("visionFromGames", () => {
  it("valeur, période d'avant et 12 semaines", () => {
    const games = [game(1), game(2, { player_count: 1 }), game(9), game(10)];
    const v = visionFromGames(games, 7, NOW);
    expect(v.success.value).toBe(1);
    expect(v.success.previous).toBe(2);
    expect(v.success.series).toHaveLength(WEEKS);
    expect(v.success.series.at(-1)).toBe(1);
    expect(v.loyal.value).toBe(1);
  });
});

describe("payingClients", () => {
  it("Pro actifs et Pass 24 h de la période, sans les Pro offerts", () => {
    const end = new Date(NOW + DAY).toISOString();
    const subs = [
      { plan: "monthly", status: "active", current_period_end: end },
      { plan: "monthly", status: "past_due", current_period_end: end },
      { plan: "manual", status: "active", current_period_end: end },
      { plan: "night", status: "active", updated_at: at(2) },
      { plan: "night", status: "active", updated_at: at(20) },
    ];
    expect(payingClients(subs, 7, NOW)).toEqual({
      value: 2,
      pro: 1,
      passes: 1,
    });
  });
});

describe("median", () => {
  it("ignore les valeurs absentes", () => {
    expect(median([3, null, 1, 2])).toBe(2);
    expect(median([1, 4])).toBe(3);
    expect(median([])).toBeNull();
  });
});

describe("funnelFromEvents", () => {
  it("compte chaque étape et les médianes", () => {
    const ev = [
      { name: "soiree_creee" },
      { name: "soiree_creee" },
      { name: "premiere_musique", props: { ms: 60000 } },
      { name: "partie_finie", props: { joueurs: 3 } },
      { name: "partie_finie", props: { joueurs: 1 } },
      { name: "qr_rejoint", props: { ms: 5000 } },
      { name: "ecran_erreur", props: { ecran: "relance_salon" } },
      { name: "ecran_erreur", props: { ecran: "site", statut: 404 } },
      { name: "ecran_erreur", props: { ecran: "site", statut: 500 } },
    ];
    const f = funnelFromEvents(ev);
    expect(f.steps.map((s) => s.n)).toEqual([2, 1, 1, 0]);
    expect(f.firstMusicMs).toBe(60000);
    expect(f.qrJoinMs).toBe(5000);
    expect(f.errorScreens).toBe(2);
  });
});

describe("playHeat et calmSlot", () => {
  it("range les parties par jour et heure de Paris", () => {
    const heat = playHeat([game(0)]);
    expect(heat[6][21]).toBe(1);
  });
  it("propose un créneau de jour, le plus calme d'habitude, dans les 48 h", () => {
    const heat = Array.from({ length: 7 }, () => Array(24).fill(5));
    heat[0][14] = heat[0][15] = heat[0][16] = 0; // lundi 14 h-17 h
    const slot = calmSlot(heat, NOW);
    expect(slot).toMatchObject({ from: 14, to: 17 });
    expect(parisParts(slot.at).dow).toBe(0);
  });
  it("ne propose jamais la nuit", () => {
    const heat = Array.from({ length: 7 }, () => Array(24).fill(1));
    const slot = calmSlot(heat, NOW);
    expect(slot.from).toBeGreaterThanOrEqual(9);
    expect(slot.to).toBeLessThanOrEqual(19);
  });
});

describe("goalProgress", () => {
  it("part atteinte et ce qui manque, plafonnée à la cible", () => {
    expect(goalProgress(1185, 1200)).toEqual({
      goal: 1200,
      part: 1185 / 1200,
      left: 15,
    });
    expect(goalProgress(31, 30)).toEqual({ goal: 30, part: 1, left: 0 });
    expect(goalProgress(null, 25)).toEqual({ goal: 25, part: 0, left: 25 });
    expect(goalProgress(10, null)).toBeNull();
  });
});
