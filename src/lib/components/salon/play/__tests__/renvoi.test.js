import { describe, it, expect, vi } from "vitest";

const { SalonPlayer } = await import("../salonPlayer.svelte.js");
const { listenJoin } = await import("../playerJoin.js");
const { PROTOCOL } = await import("../../../../shared/protocol/salon.js");

// Socket du téléphone : les accusés ne reviennent jamais, `avant(n)` est
// appelé pendant le n-ième envoi
function joueur(avant = () => {}) {
  const p = new SalonPlayer(null);
  const envois = [];
  p.socket = {
    connected: true,
    id: "a",
    on() {},
    once() {},
    emit: vi.fn(),
    timeout: () => ({
      emit(evt, data, cb) {
        envois.push({ evt, data });
        avant(envois.length);
        if (envois.length < 10) cb(new Error("timeout"));
      },
    }),
  };
  p.round = 2;
  p.protocole = 2;
  return { p, envois };
}
vi.stubGlobal("navigator", {});

describe("téléphone : réponse renvoyée tant que la manche est la même", () => {
  it("réponse sans accusé : renvoyée avec le même cmdId", () => {
    const { p, envois } = joueur();
    p.guess = "  daft punk ";
    p.submitGuess();
    expect(envois.length).toBeGreaterThan(1);
    expect(envois[0]).toMatchObject({
      evt: "salon_submit_guess",
      data: { guess: "daft punk" },
    });
    expect(new Set(envois.map((e) => e.data.cmdId)).size).toBe(1);
    expect(p.guess).toBe("");
  });

  it("manche suivante arrivée : la réponse n'est plus renvoyée", () => {
    const { p, envois } = joueur(() => (p.round = 3));
    p.guess = "daft punk";
    p.submitGuess();
    expect(envois).toHaveLength(1);
  });

  it("tout trouvé entre-temps : plus de renvoi", () => {
    const { p, envois } = joueur(() => (p.allFound = true));
    p.guess = "daft punk";
    p.submitGuess();
    expect(envois).toHaveLength(1);
  });

  it("le buzz n'est jamais renvoyé : un buzz en retard tomberait sur un autre titre", () => {
    const { p, envois } = joueur();
    p.buzz();
    expect(envois).toHaveLength(0);
    expect(p.socket.emit).toHaveBeenCalledWith("salon_buzz");
  });
});

describe("téléphone : renvoi seulement si le serveur l'annonce à l'arrivée", () => {
  function arrive(protocol) {
    const { p, envois } = joueur();
    p.protocole = 0;
    p.stopCountdowns = () => {};
    const ecoutes = {};
    const s = { ...p.socket, on: (evt, fn) => (ecoutes[evt] = fn) };
    vi.stubGlobal("localStorage", { setItem() {}, getItem: () => null });
    listenJoin(p, s, { start() {}, stop() {} }, "ABCDEF", "Léa");
    ecoutes.salon_joined({
      username: "Léa",
      token: "t",
      settings: {},
      protocol,
    });
    vi.unstubAllGlobals();
    vi.stubGlobal("navigator", {});
    p.guess = "daft punk";
    p.submitGuess();
    return { p, envois };
  }

  it("protocole annoncé : renvoyée", () => {
    expect(arrive(PROTOCOL).envois.length).toBeGreaterThan(1);
  });

  it("serveur d'avant (protocole 1 ou absent) : un seul envoi, sans cmdId", () => {
    for (const protocol of [1, undefined]) {
      const { p, envois } = arrive(protocol);
      expect(envois).toHaveLength(0);
      expect(p.socket.emit).toHaveBeenCalledWith("salon_submit_guess", {
        guess: "daft punk",
      });
    }
  });
});
