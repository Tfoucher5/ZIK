import { describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { clock, now, isoNow } from "../clock.js";
import { drawSpecial } from "../specials.js";
import { timerClock } from "../timers.js";
import { makeChoices } from "../../scoring.js";
import { pickStart } from "../../../services/music/trackIssues.js";

const DIR = join(dirname(fileURLToPath(import.meta.url)), "..");
const reel = { ...clock };
afterEach(() => Object.assign(clock, reel));

// Suite d'aléas fixée : la même soirée se rejoue à l'identique
function rejouable(valeurs) {
  let i = 0;
  clock.random = () => valeurs[i++ % valeurs.length];
}

describe("heure et hasard du moteur", () => {
  it("aucun Date.now, Math.random ni new Date() hors de clock.js", () => {
    const fautifs = readdirSync(DIR)
      .filter((f) => f.endsWith(".js") && f !== "clock.js")
      .filter((f) =>
        /\bDate\.now\b|\bMath\.random\b|new Date\(\)/.test(
          readFileSync(join(DIR, f), "utf8"),
        ),
      );
    expect(fautifs).toEqual([]);
  });

  it("l'heure remplacée vaut pour tout le moteur", () => {
    clock.now = () => 1_700_000_000_000;
    expect(now()).toBe(1_700_000_000_000);
    expect(isoNow()).toBe("2023-11-14T22:13:20.000Z");
    expect(timerClock({ timerActive: false }).now).toBe(1_700_000_000_000);
  });

  it("le même aléa tire la même manche spéciale", () => {
    const salon = {
      pro: true,
      settings: { specials: true },
      game: { currentRound: 3, special: null },
    };
    const tirages = () => {
      rejouable([0.1, 0.6, 0.9, 0.2, 0.05, 0.3]);
      return [1, 2, 3].map(() => drawSpecial(salon));
    };
    const premier = tirages();
    expect(premier.some(Boolean)).toBe(true);
    expect(tirages()).toEqual(premier);
    rejouable([0.99]);
    expect(drawSpecial(salon)).toBeNull();
  });

  it("le même aléa donne le même QCM et le même départ du titre", () => {
    const t = (artist, title) => ({ artist, title });
    const tous = [
      t("A", "Un"),
      t("A", "Deux"),
      t("B", "Trois"),
      t("C", "Quatre"),
      t("D", "Cinq"),
      t("E", "Six"),
    ];
    const qcm = (graine, cible = tous[0], liste = tous) => {
      let i = 0;
      const rnd = () => graine[i++ % graine.length];
      return makeChoices(cible, liste, " - ", rnd);
    };
    const film = (title, value) => ({
      artist: "X",
      title,
      extraAnswers: [{ label: "Film", value, clean: value, work: true }],
    });
    const films = ["Tarzan", "Mulan", "Hercule", "Bambi"].map((f, i) =>
      film(`T${i}`, f),
    );
    const maths = vi.spyOn(Math, "random");
    try {
      // leurre du même artiste (premier tirage sous 0,4), sans leurre, films
      for (const [graine, cible, liste] of [
        [[0.3, 0.8, 0.1, 0.6, 0.45, 0.9, 0.2], tous[0], tous],
        [[0.7, 0.8, 0.1, 0.6, 0.45, 0.9, 0.2], tous[0], tous],
        [[0.2, 0.9, 0.4, 0.6], films[0], films],
      ]) {
        const r = qcm(graine, cible, liste);
        expect(qcm(graine, cible, liste)).toEqual(r);
        expect(r.choices).toHaveLength(4);
      }
      expect(maths).not.toHaveBeenCalled();
    } finally {
      maths.mockRestore();
    }
    const depart = (v) =>
      pickStart({
        pinned: null,
        durationSec: 200,
        roundDuration: 30,
        minStart: 20,
        rnd: () => v,
      });
    expect(depart(0)).toBe(20);
    expect(depart(0.5)).toBe(90);
  });
});
