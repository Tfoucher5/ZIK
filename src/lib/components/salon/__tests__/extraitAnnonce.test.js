import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { SPECIAL_INTRO_MS } from "../../../data/salonOptions.js";

vi.mock("../../../client/salonClient.js", () => ({
  forgetSalon: () => {},
  takeSalonKeyFromUrl: () => null,
  patchSalonPlaylists: async () => {},
}));
vi.mock("socket.io-client", () => ({ io: () => ({}) }));

const { listenHost } = await import("../host/hostEvents.js");
const { SalonHost } = await import("../host/salonHost.svelte.js");

// Extrait reçu pendant l'annonce d'une manche spéciale (reprise d'une pause) :
// il part à la fin de l'annonce, pas pendant
describe("TV : extrait pendant l'annonce d'une manche spéciale", () => {
  let h, on;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("localStorage", { setItem: () => {}, getItem: () => null });
    h = new SalonHost(null);
    on = {};
    h.socket = { on: (evt, fn) => (on[evt] = fn), emit: vi.fn() };
    h.hostCenter = { loadMedia: vi.fn(), useAudio: vi.fn() };
    listenHost(h, h.socket);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const debut = { round: 1, total: 10, special: "x2", videoId: "vid" };

  it("l'extrait attend la fin de l'annonce et remplace la vidéo prévue", () => {
    on.salon_round_start(debut);
    on.salon_use_audio({ audioUrl: "https://cdn/x.mp3" });
    expect(h.hostCenter.useAudio).not.toHaveBeenCalled();
    vi.advanceTimersByTime(SPECIAL_INTRO_MS);
    expect(h.hostCenter.loadMedia).toHaveBeenCalledWith({
      audioUrl: "https://cdn/x.mp3",
    });
  });

  it("sans extrait reçu, la vidéo prévue part à la fin de l'annonce", () => {
    on.salon_round_start(debut);
    vi.advanceTimersByTime(SPECIAL_INTRO_MS);
    expect(h.hostCenter.loadMedia).toHaveBeenCalledWith(debut);
  });

  it("titre remplacé pendant l'annonce : le remplaçant seul, l'annonce périmée ne charge rien", () => {
    on.salon_round_start(debut);
    const remplacant = { round: 1, total: 10, special: null, videoId: "vid2" };
    on.salon_round_start(remplacant);
    vi.advanceTimersByTime(SPECIAL_INTRO_MS);
    expect(h.hostCenter.loadMedia.mock.calls).toEqual([[remplacant]]);
    expect(h.specialIntro).toBe(false);
  });

  it("hors annonce, l'extrait part tout de suite", () => {
    on.salon_round_start({ ...debut, special: null });
    on.salon_use_audio({ audioUrl: "https://cdn/x.mp3" });
    expect(h.hostCenter.useAudio).toHaveBeenCalledWith("https://cdn/x.mp3");
  });
});
