import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// Droit de pilotage lié au salon de la clé : un écran ou une régie de son
// propre salon qui rejoint ensuite un autre code comme joueur ne pilote rien
vi.mock("../../../config.js", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: null }) }),
        in: async () => ({ data: [] }),
      }),
      insert: () => ({
        select: () => ({ single: async () => ({ data: { id: "g1" } }) }),
        then: (r) => r({ error: null }),
      }),
      update: () => ({ eq: async () => ({ error: null }) }),
    }),
    rpc: async () => ({ data: null, error: null }),
  },
  getAdminClient: () => ({
    rpc: async () => ({ data: null, error: null }),
    from: () => ({ insert: () => ({ then: (r) => r({ error: null }) }) }),
  }),
}));
vi.mock("../../game/audio.js", () => ({ validPreviewUrl: () => null }));
vi.mock("../../../services/music/deezer.js", () => ({
  fetchDeezerTrackPreview: async () => null,
  deezerPreviewMatch: async () => null,
}));
const { salonRooms } = await import("../../../state.js");
const { registerSalon } = await import("../index.js");
const { CODE, CLE, makeIo, makeSocket, salonDeTest } =
  await import("./salonHarness.js");

const CIBLE = "CIBLE1";
let h;

beforeEach(() => {
  vi.useFakeTimers();
  for (const k of Object.keys(salonRooms)) delete salonRooms[k];
  salonDeTest();
  salonRooms[CIBLE] = {
    ...structuredClone(salonRooms[CODE]),
    code: CIBLE,
    adminKey: "cle-cible",
    waiting: [],
  };
  salonRooms[CIBLE].players.Victime = {
    username: "Victime",
    socketId: "v",
    token: "jeton-victime",
    score: 0,
    team: null,
    stats: { found: 0, first: 0 },
    foundFeats: [],
  };
  h = makeIo();
  registerSalon(h.io);
});

afterEach(() => {
  for (const s of Object.values(salonRooms)) {
    clearTimeout(s._hostDcTimer);
    clearTimeout(s._cleanupTimer);
  }
  vi.useRealTimers();
});

async function intrus(event) {
  const s = makeSocket("intrus", h.rooms);
  h.connecte(s);
  await s.handlers[event]({ code: CODE, key: CLE });
  await s.handlers.salon_join_player({ code: CIBLE, username: "Intrus" });
  return s;
}

describe.each(["salon_join_control", "salon_join_host"])(
  "%s puis joueur d'un autre salon",
  (event) => {
    it("ne peut pas exclure un joueur de l'autre salon", async () => {
      const s = await intrus(event);
      expect(salonRooms[CIBLE].players.Intrus).toBeDefined();
      await s.handlers.salon_kick({ username: "Victime" });
      expect(salonRooms[CIBLE].players.Victime).toBeDefined();
      expect(salonRooms[CIBLE].banned.size).toBe(0);
    });

    it("ne peut pas fermer l'autre salon", async () => {
      const s = await intrus(event);
      await s.handlers.salon_close();
      expect(salonRooms[CIBLE]).toBeDefined();
    });

    it("n'appelle pas l'aide au nom de l'autre salon", async () => {
      const s = await intrus(event);
      const ack = vi.fn();
      await s.handlers.salon_support_call({ message: "coucou" }, ack);
      expect(ack.mock.calls[0][0].ok).toBe(false);
      expect(salonRooms[CIBLE].support?.open).toBeFalsy();
    });

    it("garde la main sur son salon s'il y revient avec la clé", async () => {
      const s = await intrus(event);
      await s.handlers[event]({ code: CODE, key: CLE });
      await s.handlers.salon_close();
      expect(salonRooms[CODE]).toBeUndefined();
    });
  },
);
