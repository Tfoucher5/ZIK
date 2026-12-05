import { describe, it, expect } from "vitest";
import { soundScore } from "../soundScore.js";

const cand = (artist, title, o = {}) => ({
  artist,
  title,
  has_preview: true,
  ...o,
});
const score = (track, c) => soundScore(track, c).score;
const SURE = 90;

describe("score de confiance d'un extrait", () => {
  it("même titre, même artiste : sûr", () => {
    const r = soundScore(
      { artist: "JuL", title: "Tchikita" },
      cand("JuL", "Tchikita"),
    );
    expect(r.score).toBeGreaterThanOrEqual(SURE);
    expect(r.reasons).toEqual(["titre identique", "artiste identique"]);
  });

  it("« feat. » et « Remastered » ne comptent pas", () => {
    expect(
      score(
        { artist: "Stromae", title: "Alors on danse" },
        cand("Stromae", "Alors on danse (feat. Erik Hassle)"),
      ),
    ).toBeGreaterThanOrEqual(SURE);
    expect(
      score(
        { artist: "Queen", title: "Bohemian Rhapsody" },
        cand("Queen", "Bohemian Rhapsody - Remastered 2011", {
          version: "(Remastered 2011)",
        }),
      ),
    ).toBeGreaterThanOrEqual(SURE);
  });

  it("plusieurs artistes chez nous : l'artiste principal suffit", () => {
    expect(
      score(
        { artist: "David Guetta feat. Sia", title: "Titanium" },
        cand("David Guetta", "Titanium"),
      ),
    ).toBeGreaterThanOrEqual(SURE);
    expect(
      score(
        { artist: "JuL, SCH, Naps, Kofs", title: "Bande organisée" },
        cand("JuL", "Bande organisée"),
      ),
    ).toBeGreaterThanOrEqual(SURE);
  });

  it("presque le même : jamais sûr", () => {
    const cas = [
      [{ artist: "JuL", title: "Tchikita" }, cand("JuL", "Tchikita 2")],
      [
        { artist: "JuL", title: "Bande organisée" },
        cand("JuL", "Bande organisée 2"),
      ],
      [
        { artist: "Queen", title: "Bohemian Rhapsody" },
        cand("Queens", "Bohemian Rhapsody"),
      ],
      [{ artist: "Soprano", title: "Cosmo" }, cand("Sopranos", "Cosmo")],
      [
        { artist: "Pink Floyd", title: "Another Brick in the Wall, Pt. 2" },
        cand("Pink Floyd", "Another Brick in the Wall, Pt. 1"),
      ],
      [
        { artist: "Michel Sardou", title: "Les Lacs du Connemara" },
        cand("Michel Sardou", "Les Lacs du Connemara 2"),
      ],
      [{ artist: "Oasis", title: "Song" }, cand("Oasis", "Song - Sped Up")],
      [{ artist: "PNL", title: "Au DD" }, cand("Piano Tribute", "Au DD")],
    ];
    for (const [t, c] of cas) expect(score(t, c)).toBeLessThan(SURE);
    expect(
      score({ artist: "PNL", title: "Au DD" }, cand("PNL", "Deux frères")),
    ).toBeLessThan(60);
  });

  it("autre version connue (Live, Remix, Karaoké) : malus dit en mots", () => {
    const r = soundScore(
      { artist: "JuL", title: "Tchikita" },
      cand("JuL", "Tchikita", { version: "(Live)" }),
    );
    expect(r.score).toBeLessThan(SURE);
    expect(r.reasons).toContain("version Live");
    expect(
      score(
        { artist: "Aya Nakamura", title: "Djadja" },
        cand("Karaoke Hits", "Djadja (Karaoke Version)"),
      ),
    ).toBeLessThan(60);
  });

  it("toute autre version : à écouter, jamais sûr", () => {
    for (const v of [
      "(Taylor's Version)",
      "(Sped Up)",
      "(Demo)",
      "(Radio Edit)",
    ]) {
      const r = soundScore(
        { artist: "Taylor Swift", title: "Love Story" },
        cand("Taylor Swift", "Love Story", { version: v }),
      );
      expect(r.score).toBeLessThan(SURE);
      expect(r.score).toBeGreaterThanOrEqual(60);
      expect(r.reasons.at(-1)).toMatch(/^version « /);
    }
  });

  it("une version déjà dans notre titre n'est pas punie", () => {
    const r = soundScore(
      { artist: "Daft Punk", title: "One More Time (Live)" },
      cand("Daft Punk", "One More Time (Live)", { version: "(Live)" }),
    );
    expect(r.reasons.some((x) => x.startsWith("version"))).toBe(false);
  });

  it("un mot qui commence comme une version n'est pas une version", () => {
    const r = soundScore(
      { artist: "X", title: "Liverpool Lane" },
      cand("X", "Liverpool Lane"),
    );
    expect(r.reasons).toEqual(["titre identique", "artiste identique"]);
    expect(
      score(
        { artist: "X", title: "Intro" },
        cand("X", "Intro (Without Intro)"),
      ),
    ).toBeLessThan(SURE);
  });

  it("sans extrait : douteux au mieux", () => {
    const r = soundScore(
      { artist: "JuL", title: "Tchikita" },
      cand("JuL", "Tchikita", { has_preview: false }),
    );
    expect(r.score).toBeLessThan(60);
    expect(r.reasons).toContain("pas d'extrait");
  });

  it("version qui reprend un mot de notre titre ou cache autre chose", () => {
    expect(
      score(
        { artist: "Oasis", title: "Live Forever" },
        cand("Oasis", "Live Forever", { version: "(Live)" }),
      ),
    ).toBeLessThan(SURE);
    for (const v of ["(Mono; Remastered 2009)", "(Demo; Remastered 2010)"])
      expect(
        score(
          { artist: "The Beatles", title: "Help!" },
          cand("The Beatles", "Help!", { version: v }),
        ),
      ).toBeLessThan(SURE);
    expect(
      score(
        { artist: "X", title: "Credit Card" },
        cand("X", "Credit Card", { version: "(Edit)" }),
      ),
    ).toBeLessThan(SURE);
    expect(
      score({ artist: "X", title: "Song" }, cand("X", "Song (Undefeated)")),
    ).toBeLessThan(SURE);
  });

  it("artiste vide : 0 pour l'artiste", () => {
    const r = soundScore({ artist: "", title: "Song" }, cand(null, "Song"));
    expect(r.score).toBeLessThan(60);
    expect(r.reasons).toContain("artiste proche à 0 %");
  });

  it("champs absents ou hostiles : 0, pas d'exception", () => {
    expect(soundScore({}, { title: null, artist: 42 })).toEqual({
      score: 0,
      reasons: ["titre absent"],
    });
  });
});
