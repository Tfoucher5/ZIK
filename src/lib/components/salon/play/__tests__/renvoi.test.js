import { describe, it, expect, vi } from "vitest";

const { SalonPlayer } = await import("../salonPlayer.svelte.js");
const { ESSAIS } = await import("../../commande.js");

// Socket du téléphone : les accusés ne reviennent jamais, `avant(n)` est
// appelé avant de rendre le délai dépassé du n-ième envoi
function joueur(avant = () => {}) {
  const p = new SalonPlayer(null);
  const envois = [];
  p.socket = {
    connected: true,
    id: "a",
    emit: vi.fn(),
    timeout: () => ({
      emit(evt, data, cb) {
        envois.push({ evt, data });
        avant(envois.length);
        cb(new Error("timeout"));
      },
    }),
  };
  p.round = 2;
  return { p, envois };
}
vi.stubGlobal("navigator", {});

describe("téléphone : réponse et buzz renvoyés tant que la manche est la même", () => {
  it("réponse sans accusé : renvoyée avec le même cmdId", () => {
    const { p, envois } = joueur();
    p.guess = "  daft punk ";
    p.submitGuess();
    expect(envois).toHaveLength(ESSAIS);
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

  it("buzz sans accusé : renvoyé, jamais sur la manche suivante", () => {
    const a = joueur();
    a.p.buzz();
    expect(a.envois).toHaveLength(ESSAIS);
    expect(a.envois[0].evt).toBe("salon_buzz");
    const b = joueur(() => (b.p.round = 3));
    b.p.buzz();
    expect(b.envois).toHaveLength(1);
  });

  it("quelqu'un a buzzé entre-temps : plus de renvoi", () => {
    const { p, envois } = joueur(() => (p.buzzer = "Julie"));
    p.buzz();
    expect(envois).toHaveLength(1);
  });
});
