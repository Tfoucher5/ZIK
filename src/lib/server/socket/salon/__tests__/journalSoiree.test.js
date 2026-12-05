import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";

// Journal d'une vraie soirée : qui arrive et part, chaque manche, le podium,
// la fermeture, jamais la réponse ni le média. Base et extraits simulés.
const db = vi.hoisted(() => ({ lignes: () => [] }));

vi.mock("../../../config.js", () => {
  const query = (table) => {
    const result = () => {
      if (table === "custom_playlist_tracks") return db.lignes();
      return table === "games" ? { id: "partie" } : null;
    };
    const chain = new Proxy(
      {},
      {
        get(_, name) {
          if (name === "then")
            return (resolve) => resolve({ data: result(), error: null });
          return () => chain;
        },
      },
    );
    return chain;
  };
  const client = {
    from: query,
    rpc: async () => ({ data: null, error: null }),
  };
  client.schema = () => client;
  return { supabase: client, getAdminClient: () => client };
});
vi.mock("../../../services/music/deezer.js", () => ({
  fetchDeezerTrackPreview: async () => null,
  deezerPreviewMatch: async () => null,
  iTunesPreviewMatch: async () => null,
}));

const { salonJournal } = await import("../../../state.js");
const { resetJournal } = await import("../../../services/journal/buffer.js");
const { salonEnManche, nettoie, revive } = await import("./snapshotHarness.js");
const { soiree, pause, SECRETS, LIGNES_PLAYLIST } =
  await import("./soireeHarness.js");

db.lignes = () => LIGNES_PLAYLIST;
const h = soiree();

beforeAll(async () => {
  await h.start();
  vi.spyOn(console, "log").mockImplementation(() => {});
  resetJournal();
});

afterAll(async () => {
  await h.nettoyer();
  vi.restoreAllMocks();
  await h.stop();
});

describe("journal d'une soirée", () => {
  it("écrans, coupure, manche, podium, fermeture, numérotés dans l'ordre", async () => {
    const { tv, regie } = await h.ouvrir({}, 1);
    const alice = await h.joueur("alice");
    const bob = await h.joueur("bob");

    regie.socket.emit("salon_start");
    await tv.attend("salon_round_start");
    tv.socket.emit("salon_music_ready");
    await alice.attend("salon_timer_started");

    alice.socket.disconnect();
    await pause(40);
    const retour = await h.joueur("alice", alice.moi.token);
    for (const c of [retour, bob]) {
      await h.repondreJuste(c);
      await pause(320);
    }
    await tv.attend("salon_game_over");
    regie.socket.emit("salon_close");
    await pause(40);

    const journal = salonJournal.queue;
    const de = (type) => journal.filter((r) => r.type === type);
    expect(journal.map((r) => r.seq)).toEqual(journal.map((_, i) => i + 1));
    expect(new Set(journal.map((r) => r.salon_id)).size).toBe(1);
    expect(de("ecran_arrive").map((r) => r.data.pseudo ?? r.data.role)).toEqual(
      ["screen", "control", "alice", "bob", "alice"],
    );
    expect(de("ecran_parti")[0].data).toEqual({
      role: "player",
      pseudo: "alice",
    });
    expect(de("manche")[0].data).toMatchObject({ manche: 1 });
    expect(de("fin_manche")[0].data).toMatchObject({ manche: 1, trouves: 2 });
    expect(de("partie_finie")[0].data.manches).toBe(1);
    expect(journal.at(-1).type).toBe("salon_ferme");
    expect(JSON.stringify(journal)).not.toMatch(SECRETS);
  }, 20000);

  it("identifiant et numérotation du journal survivent à l'instantané", () => {
    const salon = salonEnManche();
    const seq = salon.journalSeq;
    const revu = revive(salon);
    nettoie(salon);
    expect(revu.journalId).toBe(salon.journalId);
    expect(revu.journalSeq).toBe(seq);
    expect(revu._journalClosed).toBeUndefined();
    expect(revu.support).toEqual(salon.support);
  });

  it("révélation : série, temps du plus rapide et départs survivent, pas les marques de manche", () => {
    const salon = salonEnManche();
    const revu = revive(salon);
    nettoie(salon);
    expect(revu.game).toMatchObject({ firstFinder: "Ana", firstFinderS: 2.4 });
    expect(revu.players.Ana.streak).toBe(3);
    expect(revu.players.Ana._closeAt).toBeUndefined();
    expect(revu.players.Ana._buzzMissAt).toBeUndefined();
    // Zoe partie : sa série l'attend avec ses points
    expect(Object.values(revu.departed)[0].streak).toBe(2);
  });
});
