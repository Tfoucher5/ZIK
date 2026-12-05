import { describe, it, expect, vi } from "vitest";

vi.mock("socket.io-client", () => ({
  io: () => ({ on() {}, emit() {}, disconnect: vi.fn() }),
}));
vi.mock("../playerEvents.js", () => ({ listenPlayer: () => {} }));

const { SalonPlayer } = await import("../salonPlayer.svelte.js");

function rejoint(p, code) {
  p.codeInput = code;
  p.usernameInput = "Ana";
  p.connectAndJoin();
}

describe("départ avec la connexion déjà perdue", () => {
  it("quitter ou changer de pseudo arrête la surveillance (verrou d'écran rendu)", () => {
    for (const part of ["leave", "changeName"]) {
      const p = new SalonPlayer(null);
      rejoint(p, "FFFFFF");
      const stop = vi.fn();
      p.stopWatch = stop;
      p[part]();
      expect(stop).toHaveBeenCalled();
    }
  });
});
