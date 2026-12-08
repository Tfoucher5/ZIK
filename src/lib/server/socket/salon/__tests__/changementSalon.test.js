import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// Un socket ne reste jamais dans deux salons : en rejoindre un autre, ou
// changer de rôle ou de pseudo, le fait partir du premier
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

const AUTRE = "AUTRE1";
let h;

beforeEach(() => {
  vi.useFakeTimers();
  for (const k of Object.keys(salonRooms)) delete salonRooms[k];
  salonDeTest();
  salonRooms[AUTRE] = {
    ...structuredClone(salonRooms[CODE]),
    code: AUTRE,
    adminKey: "cle-autre",
    waiting: [],
  };
  salonRooms[CODE].waiting = [];
  h = makeIo();
  registerSalon(h.io);
});

afterEach(() => {
  for (const s of Object.values(salonRooms)) {
    clearTimeout(s._hostDcTimer);
    clearTimeout(s._cleanupTimer);
    for (const p of Object.values(s.players)) clearTimeout(p._dcTimer);
  }
  vi.useRealTimers();
});

const dans = (s, room) => !!h.rooms.get(room)?.has(s.id);

function socket(id) {
  const s = makeSocket(id, h.rooms);
  h.connecte(s);
  return s;
}

describe("changer de salon", () => {
  it("une TV qui devient joueur ailleurs ne reçoit plus rien de son salon", async () => {
    const s = socket("tv");
    await s.handlers.salon_join_host({ code: CODE, key: CLE });
    expect(dans(s, `salon:screens:${CODE}`)).toBe(true);
    await s.handlers.salon_join_player({ code: AUTRE, username: "Ana" });
    expect(dans(s, `salon:${CODE}`)).toBe(false);
    expect(dans(s, `salon:screens:${CODE}`)).toBe(false);
    expect(dans(s, `salon:players:${AUTRE}`)).toBe(true);
    expect(s.salonAdmin).toBeNull();
    expect(salonRooms[CODE]._hostDcTimer).not.toBeNull();
  });

  it("une régie qui passe sur un autre salon quitte la première", async () => {
    const s = socket("regie");
    await s.handlers.salon_join_control({ code: CODE, key: CLE });
    await s.handlers.salon_join_control({ code: AUTRE, key: "cle-autre" });
    expect(dans(s, `salon:ctrl:${CODE}`)).toBe(false);
    expect(dans(s, `salon:ctrl:${AUTRE}`)).toBe(true);
    expect(s.salonAdmin).toBe(AUTRE);
  });

  it("un joueur en partie qui rejoint un autre salon y est compté parti", async () => {
    salonRooms[CODE].game.phase = "summary";
    const s = socket("tel");
    await s.handlers.salon_join_player({ code: CODE, username: "Ana" });
    expect(salonRooms[CODE].players.Ana.socketId).toBe("tel");
    await s.handlers.salon_join_player({ code: AUTRE, username: "Ana" });
    expect(dans(s, `salon:players:${CODE}`)).toBe(false);
    expect(salonRooms[CODE].players.Ana._disconnected).toBe(true);
    expect(salonRooms[CODE].players.Ana.socketId).toBeNull();
    expect(salonRooms[AUTRE].players.Ana.socketId).toBe("tel");
  });

  it("l'heure du décrochage est gardée pour l'admin, effacée au retour", async () => {
    salonRooms[CODE].game.phase = "summary";
    const s = socket("tel");
    await s.handlers.salon_join_player({ code: CODE, username: "Ana" });
    await s.handlers.salon_join_player({ code: AUTRE, username: "Ana" });
    const ana = salonRooms[CODE].players.Ana;
    expect(ana._offlineAt).toBe(Date.now());
    vi.advanceTimersByTime(5000);
    const t = socket("tel2");
    await t.handlers.salon_join_player({
      code: CODE,
      username: "Ana",
      token: ana.token,
    });
    expect(ana._disconnected).toBe(false);
    expect(ana._offlineAt).toBeNull();
  });

  it("un autre pseudo dans le même salon libère le premier dans le lobby", async () => {
    const s = socket("tel");
    await s.handlers.salon_join_player({ code: CODE, username: "Ana" });
    await s.handlers.salon_join_player({ code: CODE, username: "Bob" });
    expect(salonRooms[CODE].players.Ana).toBeUndefined();
    expect(salonRooms[CODE].players.Bob.socketId).toBe("tel");
    expect(dans(s, `salon:players:${CODE}`)).toBe(true);
  });

  it("revenir avec le même pseudo garde sa place", async () => {
    salonRooms[CODE].game.phase = "summary";
    const s = socket("tel");
    await s.handlers.salon_join_player({ code: CODE, username: "Ana" });
    await s.handlers.salon_join_player({
      code: CODE,
      username: "Ana",
      token: salonRooms[CODE].players.Ana.token,
    });
    expect(salonRooms[CODE].players.Ana._disconnected).toBe(false);
    expect(salonRooms[CODE].players.Ana.socketId).toBe("tel");
  });

  it("une clé refusée ailleurs ne fait pas quitter l'ancien salon", async () => {
    const s = socket("tv");
    await s.handlers.salon_join_host({ code: CODE, key: CLE });
    await s.handlers.salon_join_host({ code: AUTRE, key: "mauvaise" });
    expect(dans(s, `salon:screens:${CODE}`)).toBe(true);
    expect(s.salonAdmin).toBe(CODE);
  });
});

describe("même salon, autre rôle", () => {
  it.each([
    ["salon_join_control", "salon_join_host"],
    ["salon_join_host", "salon_join_control"],
  ])("%s puis %s : la soirée reste ouverte", async (avant, apres) => {
    const s = socket("hote");
    await s.handlers[avant]({ code: CODE, key: CLE });
    await s.handlers[apres]({ code: CODE, key: CLE });
    expect(salonRooms[CODE]._hostDcTimer).toBeNull();
    await vi.advanceTimersByTimeAsync(3 * 60 * 60 * 1000);
    expect(salonRooms[CODE]).toBeDefined();
  });
});

describe("refusé ailleurs, le joueur garde sa place", () => {
  async function joueurDeCode() {
    salonRooms[CODE].game.phase = "summary";
    const s = socket("tel");
    await s.handlers.salon_join_player({ code: CODE, username: "Ana" });
    return s;
  }
  const garde = (s) => {
    expect(dans(s, `salon:players:${CODE}`)).toBe(true);
    expect(salonRooms[CODE].players.Ana._disconnected).toBe(false);
    expect(s.salonCode).toBe(CODE);
  };

  it("banni de l'autre salon", async () => {
    const s = await joueurDeCode();
    salonRooms[AUTRE].banned.add("ana");
    await s.handlers.salon_join_player({ code: AUTRE, username: "Ana" });
    garde(s);
  });

  it("pseudo déjà pris dans l'autre salon", async () => {
    const s = await joueurDeCode();
    const b = socket("autre");
    await b.handlers.salon_join_player({ code: AUTRE, username: "Ana" });
    await s.handlers.salon_join_player({ code: AUTRE, username: "Ana" });
    garde(s);
  });

  it.each([false, true])("autre salon complet (file : %s)", async (wait) => {
    for (let i = 0; i < 12; i++) {
      const b = socket(`j${i}`);
      await b.handlers.salon_join_player({ code: AUTRE, username: `J${i}` });
    }
    const s = await joueurDeCode();
    await s.handlers.salon_join_player({ code: AUTRE, username: "Ana", wait });
    garde(s);
    expect(salonRooms[AUTRE].players.Ana).toBeUndefined();
  });
});

describe("écran sans la clé du salon", () => {
  function fauxEcran() {
    const s = socket("faux");
    s.salonRole = "screen";
    s.salonCode = CODE;
    const g = salonRooms[CODE].game;
    g.phase = "round";
    g.currentVideo = { id: "v1" };
    g.currentTrack = { id: "t1" };
    return s;
  }

  it("salon_music_ready ne lance pas le chrono", async () => {
    const s = fauxEcran();
    await s.handlers.salon_music_ready();
    expect(salonRooms[CODE].game.timerActive).toBe(false);
  });

  it("salon_video_failed ne change pas de titre", async () => {
    const s = fauxEcran();
    await s.handlers.salon_video_failed({ videoId: "v1" });
    expect(salonRooms[CODE].game.currentTrack.id).toBe("t1");
    expect(h.emissions).toEqual([]);
  });

  it.each([null, 42, { videoId: 7 }, { videoId: "x".repeat(5000) }, "v1"])(
    "salon_video_failed hostile (%j) ne plante pas",
    async (payload) => {
      const s = fauxEcran();
      s.salonAdmin = CODE;
      await s.handlers.salon_video_failed(payload);
      expect(salonRooms[CODE].game.currentTrack.id).toBe("t1");
    },
  );
});
