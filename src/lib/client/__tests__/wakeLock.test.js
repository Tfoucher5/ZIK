import { describe, it, expect, vi } from "vitest";
import { screenLock } from "../wakeLock.js";

function fauxNav({ refuse = false } = {}) {
  const verrous = [];
  const nav = {
    wakeLock: {
      request: vi.fn(async (type) => {
        if (refuse) throw new DOMException("refusé", "NotAllowedError");
        const ecoute = {};
        const l = {
          type,
          released: false,
          addEventListener: (e, f) => (ecoute[e] = f),
          release: vi.fn(async () => {
            l.released = true;
            ecoute.release?.();
          }),
          // Le navigateur libère seul le verrou quand l'onglet est caché
          perdu: () => {
            l.released = true;
            ecoute.release?.();
          },
        };
        verrous.push(l);
        return l;
      }),
    },
  };
  return { nav, verrous };
}

describe("écran de soirée tenu allumé", () => {
  it("demande un verrou d'écran et le libère", async () => {
    const { nav, verrous } = fauxNav();
    const awake = screenLock(nav);
    await awake.hold();
    expect(nav.wakeLock.request).toHaveBeenCalledWith("screen");
    awake.free();
    expect(verrous[0].released).toBe(true);
  });

  it("un seul verrou même si on le demande plusieurs fois", async () => {
    const { nav } = fauxNav();
    const awake = screenLock(nav);
    awake.hold();
    awake.hold();
    await awake.hold();
    await awake.hold();
    expect(nav.wakeLock.request).toHaveBeenCalledTimes(1);
  });

  it("repris après que le navigateur l'a lâché (onglet caché)", async () => {
    const { nav, verrous } = fauxNav();
    const awake = screenLock(nav);
    await awake.hold();
    verrous[0].perdu();
    await awake.hold();
    expect(nav.wakeLock.request).toHaveBeenCalledTimes(2);
    expect(verrous[1].released).toBe(false);
  });

  it("libéré pendant la demande : le verrou obtenu est rendu", async () => {
    const { nav, verrous } = fauxNav();
    const awake = screenLock(nav);
    const p = awake.hold();
    awake.free();
    await p;
    expect(verrous[0].released).toBe(true);
  });

  it("sans l'API (Safari ancien, Firefox) : aucune erreur", async () => {
    for (const nav of [undefined, null, {}]) {
      const awake = screenLock(nav);
      await awake.hold();
      awake.free();
    }
  });

  it("demande refusée (batterie faible) : aucune erreur", async () => {
    const { nav } = fauxNav({ refuse: true });
    const awake = screenLock(nav);
    await expect(awake.hold()).resolves.toBeUndefined();
    awake.free();
  });

  it("API qui lève tout de suite : aucune erreur", async () => {
    const nav = {
      wakeLock: {
        request: () => {
          throw new TypeError("non");
        },
      },
    };
    await expect(screenLock(nav).hold()).resolves.toBeUndefined();
  });
});
