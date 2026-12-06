import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { arm, armed, disarm, disarmAll } from "../alarms.js";
import { clock } from "../clock.js";
import { newGame } from "../shape.js";
import { dispatch } from "../actor.js";
import { salonRooms, salonJournal } from "../../../state.js";
import { salonEnManche, viaBase, revive, nettoie } from "./snapshotHarness.js";

const NOW = 1_000_000;
let game;
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(clock, "now").mockReturnValue(NOW);
  game = newGame([]);
});
afterEach(() => {
  disarmAll(game);
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("minuteurs du moteur (alarms.js)", () => {
  it("l'échéance est une donnée de la partie, le minuteur part à l'heure", () => {
    const fn = vi.fn();
    arm(game, "break", 5000, fn);
    expect(game.timers).toEqual([{ type: "break", dueAt: NOW + 5000 }]);
    expect(armed(game, "break")).toBe(true);
    vi.advanceTimersByTime(4999);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledOnce();
    expect(game.timers).toEqual([]);
    expect(armed(game, "break")).toBe(false);
  });

  it("déjà retiré quand il part : il peut se réarmer lui-même", () => {
    let n = 0;
    const encore = () => {
      expect(armed(game, "outage")).toBe(false);
      if (++n < 3) arm(game, "outage", 1000, encore);
    };
    arm(game, "outage", 1000, encore);
    vi.advanceTimersByTime(5000);
    expect(n).toBe(3);
    expect(game.timers).toEqual([]);
  });

  it("réarmer remplace : un seul minuteur par type", () => {
    const premier = vi.fn();
    const second = vi.fn();
    arm(game, "musicReady", 12_000, premier);
    arm(game, "musicReady", 3000, second);
    expect(game.timers).toEqual([{ type: "musicReady", dueAt: NOW + 3000 }]);
    vi.advanceTimersByTime(20_000);
    expect(premier).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledOnce();
  });

  it("désarmer un type laisse les autres, tout désarmer arrête tout", () => {
    const fn = vi.fn();
    arm(game, "break", 1000, fn);
    arm(game, "outage", 2000, fn);
    arm(game, "musicReady", 3000, fn);
    disarm(game, "outage");
    disarm(game, "outage");
    expect(game.timers.map((t) => t.type)).toEqual(["break", "musicReady"]);
    disarmAll(game);
    vi.advanceTimersByTime(10_000);
    expect(fn).not.toHaveBeenCalled();
    expect(game.timers).toEqual([]);
    expect(armed(game, "break")).toBe(false);
  });

  it("l'instantané garde les échéances, jamais les minuteurs ; la reprise repart sans", () => {
    const salon = salonEnManche();
    arm(salon.game, "break", 5000, () => {});
    const etat = viaBase(salon);
    expect(etat.game.timers).toEqual(salon.game.timers);
    expect(etat.game).not.toHaveProperty("_alarms");
    expect(revive(salon).game.timers).toEqual([]);
    nettoie(salon);
    disarmAll(salon.game);
  });
});

describe("minuteurs et file du salon (actor.js)", () => {
  const enFile = () => {
    salonRooms.MIN234 = { code: "MIN234", game };
    let fin;
    dispatch(salonRooms.MIN234, () => new Promise((r) => (fin = r)));
    return () => fin();
  };
  afterEach(() => delete salonRooms.MIN234);

  it("échu pendant qu'une commande attend : part après elle, toujours noté jusque-là", async () => {
    const libere = enFile();
    const fn = vi.fn();
    arm(game, "break", 1000, fn);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fn).not.toHaveBeenCalled();
    expect(armed(game, "break")).toBe(true);
    libere();
    await vi.advanceTimersByTimeAsync(0);
    expect(fn).toHaveBeenCalledOnce();
    expect(armed(game, "break")).toBe(false);
  });

  it("désarmé ou réarmé en attendant son tour : l'ancien ne part pas", async () => {
    const libere = enFile();
    const ancien = vi.fn();
    const nouveau = vi.fn();
    arm(game, "break", 1000, ancien);
    arm(game, "outage", 1000, ancien);
    await vi.advanceTimersByTimeAsync(1000);
    disarm(game, "outage");
    arm(game, "break", 5000, nouveau);
    libere();
    await vi.advanceTimersByTimeAsync(0);
    expect(ancien).not.toHaveBeenCalled();
    expect(armed(game, "break")).toBe(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(nouveau).toHaveBeenCalledOnce();
  });

  it("fermeture (disarmAll) pendant l'attente : rien ne part", async () => {
    const libere = enFile();
    const fn = vi.fn();
    arm(game, "break", 1000, fn);
    await vi.advanceTimersByTimeAsync(1000);
    disarmAll(game);
    libere();
    await vi.advanceTimersByTimeAsync(0);
    expect(fn).not.toHaveBeenCalled();
  });

  it("erreur d'un minuteur, file vide : journalisée, le process ne tombe pas", () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    salonRooms.MIN234 = { code: "MIN234", game };
    arm(game, "break", 1000, () => {
      throw new Error("boom");
    });
    expect(() => vi.advanceTimersByTime(1000)).not.toThrow();
    expect(errors.mock.calls[0][0]).toBe("[minuteur] break");
    expect(salonJournal.queue.at(-1)).toMatchObject({
      type: "erreur",
      data: { handler: "minuteur break" },
    });
  });

  it("erreur d'un minuteur passé par la file : journalisée, la file continue", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const libere = enFile();
    arm(game, "break", 1000, () => {
      throw new Error("boom");
    });
    await vi.advanceTimersByTimeAsync(1000);
    libere();
    await vi.advanceTimersByTimeAsync(0);
    expect(errors.mock.calls[0][0]).toBe("[minuteur] break");
    expect(salonJournal.queue.at(-1)).toMatchObject({
      type: "erreur",
      data: { handler: "minuteur break" },
    });
    const ensuite = vi.fn();
    dispatch(salonRooms.MIN234, ensuite);
    expect(ensuite).toHaveBeenCalled();
  });
});
