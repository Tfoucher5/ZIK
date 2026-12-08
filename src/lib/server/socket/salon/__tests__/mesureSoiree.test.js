import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";

// Mesure d'audience d'une vraie soirée : les moments clés partent dans le
// tampon par track(), sans pseudo ni code de salon. Base et extraits simulés.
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

const { analytics, salonRooms } = await import("../../../state.js");
const { resetAnalytics } =
  await import("../../../services/analytics/buffer.js");
const { soiree, pause, LIGNES_PLAYLIST } = await import("./soireeHarness.js");

db.lignes = () => LIGNES_PLAYLIST;
const h = soiree();
const mesures = () => analytics.queue.map((e) => [e.name, e.props]);

beforeAll(async () => {
  await h.start();
  vi.spyOn(console, "log").mockImplementation(() => {});
  resetAnalytics();
});

afterAll(async () => {
  await h.nettoyer();
  vi.restoreAllMocks();
  await h.stop();
});

describe("mesure d'audience d'une soirée", () => {
  it("création, entrées, retardataire, reconnexion, fin, relance, abandon", async () => {
    const { tv, regie } = await h.ouvrir({}, 1);
    const alice = await h.joueur("alice");
    const bob = await h.joueur("bob");

    regie.socket.emit("salon_start");
    await tv.attend("salon_round_start");
    tv.socket.emit("salon_music_ready");
    await alice.attend("salon_timer_started");

    // Retardataire en pleine manche, puis Alice coupe et revient avec son jeton
    const carole = await h.joueur("carole");
    alice.socket.disconnect();
    await pause(40);
    const retour = await h.joueur("alice", alice.moi.token);

    for (const c of [retour, bob, carole]) {
      await h.repondreJuste(c);
      await pause(320);
    }
    await tv.attend("salon_game_over");

    // Encore une partie, fermée en pleine manche ; l'hôte a un compte, gardé à
    // part pour écarter les soirées des comptes admin (jamais écrit en base)
    salonRooms[h.code].hostUserId = "hote-1";
    regie.socket.emit("salon_restart");
    await tv.attend("salon_round_start", 2);
    tv.socket.emit("salon_music_ready");
    await bob.attend("salon_timer_started", 2);
    regie.socket.emit("salon_close");
    await pause(40);

    const compte = { compte: false };
    expect(mesures()).toEqual([
      ["soiree_creee", { pro: false, compte: false, mode: "free" }],
      ["joueur_entre", { retard: false, ...compte }],
      ["joueur_entre", { retard: false, ...compte }],
      ["premiere_musique", { ms: expect.any(Number) }],
      ["joueur_entre", { retard: true, ...compte }],
      ["reconnexion", {}],
      ["partie_finie", { joueurs: 3, manches: 1 }],
      ["soiree_relancee", { parties: 1 }],
      ["partie_abandonnee", { joueurs: 3, manches: 0 }],
    ]);
    expect(JSON.stringify(analytics.queue)).not.toMatch(
      new RegExp(`alice|bob|carole|${h.code}`),
    );
    for (const e of analytics.queue) expect(e.visitor).toBeUndefined();
    expect(analytics.queue.map((e) => e.host ?? null)).toEqual([
      ...Array(7).fill(null),
      "hote-1",
      "hote-1",
    ]);
  }, 20000);
});
