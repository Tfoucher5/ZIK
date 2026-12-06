import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { arm, armed, disarm, disarmAll } from "../alarms.js";
import { clock } from "../clock.js";
import { newGame } from "../shape.js";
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
