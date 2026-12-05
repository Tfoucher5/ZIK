import { describe, it, expect, vi } from "vitest";
import { reloadIfStale } from "../protocol.js";

function fakeWin() {
  const store = {};
  return {
    location: { reload: vi.fn() },
    sessionStorage: {
      getItem: (k) => store[k] ?? null,
      setItem: (k, v) => (store[k] = v),
    },
  };
}

describe("écran sur une ancienne version", () => {
  it("même version ou serveur ancien sans numéro : rien", () => {
    const win = fakeWin();
    expect(reloadIfStale({ protocol: 1 }, { mine: 1, win })).toBe(false);
    expect(reloadIfStale({}, { mine: 1, win })).toBe(false);
    expect(reloadIfStale(null, { mine: 1, win })).toBe(false);
    expect(win.location.reload).not.toHaveBeenCalled();
  });

  it("version différente dans une soirée calme : rechargé une seule fois", () => {
    const win = fakeWin();
    expect(
      reloadIfStale({ protocol: 2, phase: "lobby" }, { mine: 1, win }),
    ).toBe(true);
    expect(
      reloadIfStale({ protocol: 2, phase: "lobby" }, { mine: 1, win }),
    ).toBe(false);
    expect(win.location.reload).toHaveBeenCalledOnce();
    expect(reloadIfStale({ protocol: 3 }, { mine: 1, win })).toBe(true);
  });

  it("en pleine partie : jamais", () => {
    const win = fakeWin();
    for (const phase of ["starting", "round", "summary"])
      expect(reloadIfStale({ protocol: 2, phase }, { mine: 1, win })).toBe(
        false,
      );
    expect(
      reloadIfStale({ protocol: 2, phase: "gameover" }, { mine: 1, win }),
    ).toBe(true);
  });

  it("stockage refusé : recharge quand même", () => {
    const win = fakeWin();
    win.sessionStorage.getItem = () => {
      throw new Error("refusé");
    };
    expect(reloadIfStale({ protocol: 2 }, { mine: 1, win })).toBe(true);
    expect(win.location.reload).toHaveBeenCalled();
  });
});
