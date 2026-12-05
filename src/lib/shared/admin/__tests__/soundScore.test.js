import { describe, it, expect } from "vitest";
import { soundScore, scoreLabel } from "../soundScore.js";

const cand = (artist, title, o = {}) => ({
  artist,
  title,
  preview_url: "https://cdn/x.mp3",
  ...o,
});

describe("score de confiance d'un extrait", () => {
  it("même titre, même artiste : sûr", () => {
    const r = soundScore(
      { artist: "JuL", title: "Tchikita" },
      cand("JuL", "Tchikita"),
    );
    expect(r.score).toBeGreaterThanOrEqual(90);
    expect(r.reasons).toEqual(["titre identique", "artiste identique"]);
    expect(scoreLabel(r.score)).toBe("sûr");
  });

  it("« feat. » et « Remastered » ne comptent pas", () => {
    const r = soundScore(
      { artist: "Stromae", title: "Alors on danse" },
      cand("Stromae", "Alors on danse (feat. Erik Hassle)"),
    );
    expect(scoreLabel(r.score)).toBe("sûr");
    const s = soundScore(
      { artist: "Queen", title: "Bohemian Rhapsody" },
      cand("Queen", "Bohemian Rhapsody - Remastered 2011"),
    );
    expect(scoreLabel(s.score)).toBe("sûr");
  });

  it("autre version (Live, Remix, Karaoké) : malus dit en mots", () => {
    const r = soundScore(
      { artist: "JuL", title: "Tchikita" },
      cand("JuL", "Tchikita", { version: "(Live)" }),
    );
    expect(r.score).toBeLessThan(90);
    expect(r.reasons).toContain("version Live");
    const k = soundScore(
      { artist: "Aya Nakamura", title: "Djadja" },
      cand("Karaoke Hits", "Djadja (Karaoke Version)"),
    );
    expect(scoreLabel(k.score)).toBe("douteux");
  });

  it("une version déjà dans notre titre n'est pas punie", () => {
    const r = soundScore(
      { artist: "Daft Punk", title: "One More Time (Live)" },
      cand("Daft Punk", "One More Time (Live)"),
    );
    expect(r.reasons.some((x) => x.startsWith("version"))).toBe(false);
  });

  it("autre artiste ou autre titre : jamais sûr", () => {
    expect(
      scoreLabel(
        soundScore(
          { artist: "PNL", title: "Au DD" },
          cand("Piano Tribute", "Au DD"),
        ).score,
      ),
    ).not.toBe("sûr");
    expect(
      scoreLabel(
        soundScore(
          { artist: "PNL", title: "Au DD" },
          cand("PNL", "Deux frères"),
        ).score,
      ),
    ).toBe("douteux");
  });

  it("sans extrait : douteux au mieux", () => {
    const r = soundScore(
      { artist: "JuL", title: "Tchikita" },
      cand("JuL", "Tchikita", { preview_url: null }),
    );
    expect(scoreLabel(r.score)).toBe("douteux");
    expect(r.reasons).toContain("pas d'extrait");
  });

  it("champs absents ou hostiles : un score borné, pas d'exception", () => {
    const r = soundScore({}, { title: null, artist: 42 });
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.score).toBeLessThanOrEqual(100);
  });
});
