import { describe, it, expect } from "vitest";
import { countRound, revealFacts } from "../reveal.js";

const player = (username, over = {}) => ({
  username,
  score: 0,
  stats: { found: 0, first: 0 },
  foundTitle: false,
  foundArtist: false,
  ...over,
});

function salon(mode, players, game = {}) {
  return {
    settings: { answerMode: mode },
    players: Object.fromEntries(players.map((p) => [p.username, p])),
    departed: {},
    game: { firstFinder: null, ...game },
  };
}

const full = { foundTitle: true, foundArtist: true, _fullFoundCounted: true };

describe("révélation : ce que la TV montre en fin de manche", () => {
  it("réponse libre : combien et quoi, le plus rapide et son temps", () => {
    const s = salon(
      "free",
      [
        player("Sam", full),
        player("Inès", full),
        player("Lou", { foundTitle: true }),
        player("Noé", { foundArtist: true }),
        player("Jade"),
      ],
      { firstFinder: "Inès", firstFinderS: 2.437 },
    );
    countRound(s);
    expect(revealFacts(s)).toEqual({
      mode: "free",
      special: null,
      players: 5,
      found: 4,
      parts: { both: 2, title: 1, artist: 1 },
      fastest: { username: "Inès", s: 2.4 },
      streak: null,
    });
    expect(s.players.Inès.stats).toEqual({ found: 1, first: 1 });
    expect(s.players.Lou.stats.found).toBe(0);
  });

  it("série : deux manches de suite au moins, cassée par une manche ratée", () => {
    const sam = player("Sam", { ...full, streak: 3, score: 900 });
    const lou = player("Lou", { ...full, streak: 3, score: 400 });
    const s = salon("free", [sam, lou, player("Noé", { streak: 5 })]);
    countRound(s);
    expect(revealFacts(s).streak).toEqual({ username: "Sam", n: 4 });
    expect(s.players.Noé.streak).toBe(0);
  });

  it("personne : le pseudo seul du premier qui a chauffé, jamais son texte", () => {
    const s = salon("free", [
      player("Lou", { _closeAt: 20 }),
      player("Sam", { _closeAt: 10 }),
      player("Noé"),
    ]);
    countRound(s);
    const r = revealFacts(s);
    expect(r).toMatchObject({ found: 0, fastest: null, closest: "Sam" });
    expect(Object.keys(r)).not.toContain("guess");
  });

  it("titre et artiste sans le feat : la salle a trouvé, pas de « plus proche »", () => {
    const s = salon("free", [
      player("Sam", { foundTitle: true, foundArtist: true }),
      player("Noé", { _closeAt: 5 }),
    ]);
    countRound(s);
    const r = revealFacts(s);
    expect(r).toMatchObject({ found: 1, parts: { both: 1 } });
    expect(r.closest).toBeUndefined();
    expect(s.players.Sam.streak).toBe(0);
  });

  it("personne et personne n'a chauffé : pas de plus proche", () => {
    const s = salon("free", [player("Noé")]);
    expect(revealFacts(s).closest).toBeNull();
  });

  it("QCM : votes par case, trouvés = la bonne case, temps du choix", () => {
    const s = salon(
      "multiple",
      [
        player("Sam", {
          _fullFoundCounted: true,
          _choiceIndex: 1,
          _choiceTimeTaken: 3.06,
        }),
        player("Lou", {
          _fullFoundCounted: true,
          _choiceIndex: 1,
          _choiceTimeTaken: 5,
        }),
        player("Noé", { _fullFoundCounted: true, _choiceIndex: 2 }),
        player("Jade"),
      ],
      {
        choices: ["a", "b", "c", "d"],
        correctChoiceIndex: 1,
        firstFinder: "Sam",
        special: "double",
      },
    );
    countRound(s);
    const r = revealFacts(s);
    expect(r).toMatchObject({
      found: 2,
      mode: "multiple",
      special: "double",
      votes: [
        { label: "a", n: 0 },
        { label: "b", n: 2 },
        { label: "c", n: 1 },
        { label: "d", n: 0 },
      ],
      fastest: { username: "Sam", s: 3.1 },
    });
    expect(r.parts).toBeUndefined();
    expect(r.closest).toBeUndefined();
    expect(s.players.Noé.stats.found).toBe(0);
  });

  it("buzzer : ceux qui ont raté leur buzz", () => {
    const s = salon(
      "buzzer",
      [
        player("Inès", full),
        player("Lou", { _buzzLocked: true, _buzzMissAt: 20 }),
        player("Sam", { _buzzLocked: true, _buzzMissAt: 10 }),
      ],
      { firstFinder: "Inès", firstFinderS: 3.12 },
    );
    expect(revealFacts(s)).toMatchObject({
      buzzMisses: ["Sam", "Lou"],
      fastest: { username: "Inès", s: 3.1 },
    });
  });

  it("un joueur parti reste compté dans ses stats mais pas dans la manche montrée", () => {
    const s = salon("free", [player("Sam", full)]);
    s.departed = { t1: { ...player("Lou", full), inGame: true, left: true } };
    countRound(s);
    expect(s.departed.t1.stats.found).toBe(1);
    expect(revealFacts(s)).toMatchObject({ players: 1, found: 1 });
  });
});

describe("série d'un joueur : revanche et départ", () => {
  it("remise à zéro à la nouvelle partie, rendue au joueur qui revient", async () => {
    const { resetStats, addPlayer } = await import("../players.js");
    const { departPlayer, restoreDeparted } = await import("../departed.js");
    const s = salon("free", []);
    s.game.phase = "round";
    const lou = addPlayer(s, "Lou", "s1");
    lou.streak = 3;
    departPlayer(s, "Lou");
    const back = addPlayer(s, "Lou", "s2", lou.token);
    restoreDeparted(s, back, lou.token);
    expect(back.streak).toBe(3);
    resetStats(s);
    expect(s.players.Lou.streak).toBe(0);
  });
});
