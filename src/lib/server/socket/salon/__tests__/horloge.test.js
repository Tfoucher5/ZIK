import { describe, it, expect, afterEach } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { clock, now, isoNow } from "../clock.js";
import { drawSpecial } from "../specials.js";
import { timerClock } from "../timers.js";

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
});
