import { describe, it, expect } from "vitest";
import {
  artistOf,
  initials,
  hue,
  sticker,
  revealSide,
  bandStats,
  bandKicker,
} from "../reveal/revealView.js";

const base = {
  mode: "free",
  special: null,
  players: 12,
  found: 7,
  fastest: { username: "Inès", s: 2.4 },
  streak: { username: "Sam", n: 4 },
  parts: { both: 4, title: 2, artist: 1 },
};

describe("révélation sans clip : la zone du clip selon le mode", () => {
  it("pochette générée : artiste, deux initiales, teinte stable", () => {
    expect(artistOf("Stromae - Alors on danse")).toBe("Stromae");
    expect(initials("Stromae")).toBe("ST");
    expect(initials("Céline Dion")).toBe("CD");
    expect(initials("")).toBe("?");
    expect(initials("-M-")).toBe("M");
    expect(initials("P!nk")).toBe("PN");
    expect(initials("🎵 Daft Punk")).toBe("DP");
    expect(hue("Stromae")).toBe(hue("Stromae"));
    expect(hue("Stromae")).toBeGreaterThanOrEqual(0);
    expect(hue("Stromae")).toBeLessThan(360);
  });

  it("autocollant : ×2 en points doubles, 5 s en intro éclair, rien sinon", () => {
    expect(sticker("double").big).toBe("×2");
    expect(sticker("flash").big).toBe("5 s");
    expect(sticker("sprint")).toBeNull();
    expect(sticker(null)).toBeNull();
  });

  it("réponse libre : combien ont trouvé et quoi", () => {
    expect(revealSide(base)).toEqual({
      kind: "count",
      kicker: "Ont trouvé",
      n: 7,
      of: 12,
      note: "Titre et artiste : 4 · titre seul : 2 · artiste seul : 1",
    });
    const one = revealSide({
      ...base,
      found: 1,
      parts: { both: 1, title: 0, artist: 0 },
    });
    expect(one.kicker).toBe("A trouvé");
    expect(one.note).toBeNull();
  });

  it("personne : le pseudo seul du plus proche", () => {
    const s = revealSide({ ...base, found: 0, fastest: null, closest: "Lou" });
    expect(s).toMatchObject({ kicker: "Personne ne l'a eue", n: 0 });
    expect(s.note).toBe("Le plus proche : Lou.");
    expect(revealSide({ ...base, found: 0, closest: null }).note).toBeNull();
  });

  it("intro éclair : trouvé en 5 s d'écoute", () => {
    const s = revealSide({ ...base, special: "flash" });
    expect(s.kicker).toBe("Trouvé en 5 s d'écoute");
    expect(s.note).toMatch(/5 secondes/);
  });

  it("QCM : les votes, la bonne case marquée", () => {
    const votes = [
      { label: "Formidable", n: 2 },
      { label: "Alors on danse", n: 7 },
    ];
    const s = revealSide({ ...base, mode: "multiple", votes }, 1);
    expect(s.kind).toBe("votes");
    expect(s.rows.map((r) => r.right)).toEqual([false, true]);
  });

  it("buzzer : qui a buzzé, son temps, les buzz ratés avant", () => {
    const rv = {
      ...base,
      mode: "buzzer",
      fastest: { username: "Inès", s: 3.1 },
      buzzMisses: ["Sam"],
    };
    expect(revealSide(rv)).toEqual({
      kind: "buzz",
      kicker: "A buzzé",
      name: "Inès",
      stamp: "Bonne réponse · 3,1 s",
      note: "Buzz raté juste avant : Sam.",
    });
    const two = revealSide({
      ...rv,
      fastest: { username: "Inès", s: null },
      buzzMisses: ["Sam", "Lou"],
    });
    expect(two.stamp).toBe("Bonne réponse");
    expect(two.note).toBe("Buzz ratés juste avant : Sam, Lou.");
    const none = revealSide({ ...rv, found: 0, fastest: null, closest: null });
    expect(none.note).toBe("Buzz raté : Sam.");
  });

  it("révélation d'avant la mise à jour : rien à droite du disque", () => {
    expect(revealSide(undefined)).toBeNull();
  });
});

describe("bandeau : « Le plus rapide » et « Série »", () => {
  it("les deux, avec le temps", () => {
    expect(bandStats(base)).toEqual([
      { label: "Le plus rapide", value: "Inès · 2,4 s" },
      { label: "Série", value: "Sam · 4 de suite" },
    ]);
  });

  it("au buzzer, le plus rapide est déjà dans la zone du clip", () => {
    expect(bandStats({ ...base, mode: "buzzer" })).toEqual([
      { label: "Série", value: "Sam · 4 de suite" },
    ]);
  });

  it("sans temps, sans série, ou sans données de révélation", () => {
    expect(
      bandStats({
        ...base,
        fastest: { username: "Noé", s: null },
        streak: null,
      }),
    ).toEqual([{ label: "Le plus rapide", value: "Noé" }]);
    expect(bandStats(undefined, "Lou")).toEqual([
      { label: "Le plus rapide", value: "Lou" },
    ]);
    expect(bandStats(undefined, null)).toEqual([]);
  });
});

describe("révélation : cas limites", () => {
  it("la note commence par une majuscule même sans « titre et artiste »", () => {
    const s = revealSide({
      ...base,
      found: 2,
      parts: { both: 0, title: 1, artist: 1 },
    });
    expect(s.note).toBe("Titre seul : 1 · artiste seul : 1");
    expect(
      revealSide({ ...base, found: 1, parts: { both: 0, title: 0, artist: 1 } })
        .note,
    ).toBe("Artiste seul : 1");
  });

  it("toute la salle a raté son buzz : trois pseudos puis le compte", () => {
    const buzzMisses = ["A", "B", "C", "D", "E"];
    const s = revealSide({
      ...base,
      mode: "buzzer",
      found: 0,
      fastest: null,
      closest: null,
      buzzMisses,
    });
    expect(s.note).toBe("Buzz ratés : A, B, C et 2 autres.");
    const won = revealSide({
      ...base,
      mode: "buzzer",
      buzzMisses: ["A", "B", "C", "D"],
    });
    expect(won.note).toBe("Buzz ratés juste avant : A, B, C et 1 autre.");
  });

  it("données incomplètes : mode absent, QCM sans votes → simple compteur", () => {
    const noMode = { ...base, mode: undefined };
    expect(revealSide(noMode).kind).toBe("count");
    expect(revealSide({ ...base, mode: "multiple", votes: [] }).kind).toBe(
      "count",
    );
  });

  it("sur-titre du bandeau : manche spéciale, raison, œuvre", () => {
    expect(bandKicker({ reason: "Temps écoulé !" })).toBe("Temps écoulé !");
    expect(
      bandKicker({
        reason: "Temps écoulé !",
        reveal: { special: "flash" },
        work: { label: "Film", value: "Titanic" },
      }),
    ).toBe("Intro éclair · Temps écoulé ! · Film");
  });

  it("buzzer avec clip : le plus rapide reste dans le bandeau", () => {
    const rv = { ...base, mode: "buzzer" };
    expect(bandStats(rv, "Inès", { clip: true })[0].label).toBe(
      "Le plus rapide",
    );
  });
});
