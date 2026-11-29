import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("../snapshot.js", () => ({
  saveSnapshot: async () => {},
  freezeAndSaveAll: async () => {},
  purgeSnapshots: async () => {},
  dropSnapshot: async () => {},
  restoreSalon: async () => {},
}));

const db = vi.hoisted(() => ({ inserts: [], updates: [] }));
vi.mock("../../../config.js", () => ({
  supabase: {},
  getAdminClient: () => ({
    schema() {
      return this;
    },
    rpc: () => ({ then: () => {} }),
    from: (table) => ({
      insert: (rows) => {
        db.inserts.push({ table, rows });
        return {
          then: (r) => r({ error: null }),
          select: () => ({ single: async () => ({ data: { id: "g-2" } }) }),
        };
      },
      update: (row) => {
        const entry = { table, row };
        db.updates.push(entry);
        return {
          eq: (_, id) => {
            entry.id = id;
            return { then: (r) => r({ error: null }) };
          },
        };
      },
    }),
  }),
}));

const { salonRooms } = await import("../../../state.js");
const { registerSalon } = await import("../index.js");
const { addPlayer } = await import("../players.js");
const { CODE, CLE, makeIo, makeSocket, salonDeTest } =
  await import("./salonHarness.js");

afterEach(() => {
  const g = salonRooms[CODE]?.game;
  clearInterval(g?.interval);
  clearTimeout(g?.breakTimer);
  clearTimeout(g?.musicReadyTimer);
  clearTimeout(salonRooms[CODE]?._cleanupTimer);
  delete salonRooms[CODE];
});

describe("revanche depuis le récap d'une manche", () => {
  it("ferme la partie coupée en base avec ses manches et ses scores", async () => {
    salonDeTest();
    const h = makeIo();
    registerSalon(h.io);
    const regie = makeSocket("regie", h.rooms);
    h.connecte(regie);
    regie.handlers.salon_join_control({ code: CODE, key: CLE });

    const salon = salonRooms[CODE];
    addPlayer(salon, "Ana", "s1").score = 300;
    salon.game.phase = "summary";
    salon.game.dbGameId = "g-1";
    salon.game.history = [{}, {}];
    salon.game.fullPlaylist = [{ id: "a", title: "A", youtube_id: "va" }];

    regie.handlers.salon_restart();
    await new Promise((r) => setImmediate(r));

    const fin = db.updates.find((u) => u.id === "g-1");
    expect(fin.row).toMatchObject({ rounds_played: 2, player_count: 1 });
    expect(fin.row.ended_at).toBeTruthy();
    const joueurs = db.inserts.find((i) => i.table === "salon_players");
    expect(joueurs.rows).toEqual([
      expect.objectContaining({ game_id: "g-1", username: "Ana", score: 300 }),
    ]);
    expect(salon.game.dbGameId).toBe("g-2");
  });
});
