import { describe, it, expect } from "vitest";
import {
  span,
  phaseSteps,
  headline,
  screenChips,
  listTag,
  listSub,
} from "../heart.js";

const NOW = 1_800_000_000_000;
const h = (over = {}) => ({
  code: "K7P2QX",
  step: "round",
  round: 6,
  rounds: 10,
  players: 38,
  found: 21,
  paused: false,
  outage: false,
  screens: 1,
  controls: 1,
  offline: [{ pseudo: "Noé" }, { pseudo: "Jade" }],
  timers: [{ label: "Fin de manche", at: NOW + 25_000 }],
  ...over,
});

describe("textes du cœur", () => {
  it("durées courtes", () => {
    expect(span(6000)).toBe("0:06");
    expect(span(130_000)).toBe("2:10");
    expect(span(3_900_000)).toBe("1 h 05");
    expect(span(-5)).toBe("0:00");
  });

  it("manche en cours : chrono et joueurs qui ont trouvé", () => {
    expect(headline(h(), NOW)).toEqual({
      title: "Manche 6/10 en cours · fin du chrono dans 0:25",
      sub: "La musique joue sur la TV. 21 joueurs sur 38 ont déjà trouvé.",
    });
  });

  it("pause et panne se disent avant tout", () => {
    expect(headline(h({ paused: true, outage: true }), NOW)).toEqual({
      title: "Manche 6/10 en pause",
      sub: "Musique en panne. 21 joueurs sur 38 ont déjà trouvé.",
    });
  });

  it("QCM pendant la manche : « répondu », pas « trouvé » ; panne dite en recherche", () => {
    expect(headline(h({ qcm: true }), NOW).sub).toMatch(
      /21 joueurs sur 38 ont déjà répondu\.$/,
    );
    expect(headline(h({ step: "media", outage: true }), NOW).sub).toBe(
      "Musique en panne : la partie attend.",
    );
  });

  it("chaque phase a sa phrase", () => {
    expect(headline(h({ step: "lobby", players: 1 }), NOW).title).toBe(
      "Accueil des joueurs",
    );
    expect(headline(h({ step: "media" }), NOW).title).toMatch(
      /musique en approche/,
    );
    expect(headline(h({ step: "summary", found: 1 }), NOW).sub).toBe(
      "1 joueur sur 38 a trouvé.",
    );
    expect(headline(h({ step: "gameover" }), NOW).title).toBe("Partie finie");
    expect(headline(h({ step: "starting" }), NOW).title).toBe(
      "Lancement de la partie",
    );
  });

  it("une seule phase allumée, celles d'avant passées", () => {
    const s = phaseSteps(h());
    expect(s.filter((x) => x.on).map((x) => x.label)).toEqual(["Manche · 6"]);
    expect(s.filter((x) => x.done).map((x) => x.key)).toEqual([
      "lobby",
      "starting",
      "media",
    ]);
  });

  it("pastilles d'écrans : orange s'il manque des téléphones, rouge sans TV", () => {
    expect(screenChips(h())).toEqual([
      { label: "TV connectée", tone: "good" },
      { label: "Régie connectée", tone: "good" },
      { label: "36/38 téléphones", tone: "warn" },
    ]);
    expect(screenChips(h({ screens: 0, controls: 0, offline: [] }))).toEqual([
      { label: "TV absente", tone: "bad" },
      { label: "Pas de régie", tone: "" },
      { label: "38/38 téléphones", tone: "good" },
    ]);
  });

  it("liste : appelle, hôte parti, calme", () => {
    expect(listTag({ calling: true, hostGone: true }).label).toBe("appelle");
    expect(listTag({ hostGone: true }).label).toBe("hôte parti");
    expect(listTag({}).label).toBe("calme");
    expect(listSub({ phase: "round", round: 6, rounds: 10, players: 38 })).toBe(
      "Manche 6/10 · 38 joueurs",
    );
    expect(listSub({ phase: "lobby", players: 1 })).toBe("Accueil · 1 joueur");
  });
});
