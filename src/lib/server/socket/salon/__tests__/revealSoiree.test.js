import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";

// Révélation d'une vraie soirée : les données de fin de manche pour la TV,
// le pseudo seul du plus proche, jamais ce qu'un joueur a tapé.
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

const { salonRooms } = await import("../../../state.js");
const { checkClose, checkMatch } = await import("../../scoring.js");
const { soiree, pause, LIGNES_PLAYLIST } = await import("./soireeHarness.js");

db.lignes = () => LIGNES_PLAYLIST;
const h = soiree();

beforeAll(async () => {
  await h.start();
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterAll(async () => {
  await h.nettoyer();
  vi.restoreAllMocks();
  await h.stop();
});

describe("révélation d'une soirée", () => {
  it("manche trouvée puis manche ratée : chiffres, plus rapide, plus proche en pseudo seul", async () => {
    const { tv, regie } = await h.ouvrir({}, 3);
    const alice = await h.joueur("alice");
    const bob = await h.joueur("bob");
    // « Révéler » est réservé à ZIK Pro
    salonRooms[h.code].pro = true;

    regie.socket.emit("salon_start");
    await tv.attend("salon_round_start");
    tv.socket.emit("salon_music_ready");
    await alice.attend("salon_timer_started");
    await h.repondreJuste(alice);
    await pause(320);
    regie.socket.emit("salon_reveal");
    const fin = await tv.attend("salon_round_end");
    expect(fin.reveal).toMatchObject({
      players: 2,
      found: 1,
      parts: { both: 1, title: 0, artist: 0 },
      fastest: { username: "alice" },
      streak: null,
    });
    expect(fin.reveal.fastest.s).toBeGreaterThanOrEqual(0);

    regie.socket.emit("salon_next_round");
    await tv.attend("salon_round_start", 2);
    tv.socket.emit("salon_music_ready");
    await bob.attend("salon_timer_started", 2);
    // Une réponse « qui chauffe » sans être juste, prise au moteur de score
    const cible = h.trackEnCours().cleanTitle;
    const abime = (n) =>
      [...cible].map((c, i) => (i % 2 && i < 2 * n ? "q" : c)).join("");
    const presque = [2, 3, 4, 5]
      .map(abime)
      .find((g) => checkClose(g, cible) && !checkMatch(g, cible));
    expect(presque).toBeTruthy();
    bob.socket.emit("salon_submit_guess", { guess: presque });
    await pause(320);
    regie.socket.emit("salon_reveal");
    const rate = await tv.attend("salon_round_end", 2);
    expect(rate.reveal).toMatchObject({
      found: 0,
      fastest: null,
      closest: "bob",
    });
    // Ce que bob a tapé ne part à personne
    for (const c of [tv, alice, bob])
      expect(JSON.stringify(c.de("salon_round_end"))).not.toContain(presque);
    // Les chiffres de la révélation sont pour la TV, pas pour les téléphones
    for (const c of [alice, bob])
      for (const d of c.de("salon_round_end")) expect(d.reveal).toBeUndefined();

    // Manche 3, personne ne tape : celui qui a chauffé à la 2 n'est plus nommé
    regie.socket.emit("salon_next_round");
    await tv.attend("salon_round_start", 3);
    tv.socket.emit("salon_music_ready");
    await bob.attend("salon_timer_started", 3);
    regie.socket.emit("salon_reveal");
    const vide = await tv.attend("salon_round_end", 3);
    expect(vide.reveal).toMatchObject({ found: 0, closest: null });
  }, 20000);
});
