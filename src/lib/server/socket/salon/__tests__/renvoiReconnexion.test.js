import {
  describe,
  it,
  expect,
  vi,
  beforeAll,
  afterAll,
  afterEach,
} from "vitest";

// Téléphone qui coupe et revient pendant qu'il attend l'accusé de sa réponse
// (components/salon/commande.js), avec le vrai serveur et le vrai client.
const db = vi.hoisted(() => ({
  lignes: () => [],
  inserts: {},
  exec: vi.fn(),
}));

vi.mock("child_process", async (original) => ({
  ...(await original()),
  execFile: db.exec,
}));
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
          if (name === "insert")
            return (rows) => {
              (db.inserts[table] ??= []).push(rows);
              return chain;
            };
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

const { envoyer } = await import("../../../../components/salon/commande.js");
const { PROTOCOL } = await import("../../../../shared/protocol/salon.js");
const { soiree, pause, LIGNES_PLAYLIST } = await import("./soireeHarness.js");

db.lignes = () => LIGNES_PLAYLIST;
const h = soiree();
const { ouvrir, joueur } = h;

beforeAll(async () => {
  await h.start();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      throw new Error("réseau interdit en test");
    }),
  );
});

afterEach(async () => {
  await h.nettoyer();
  db.inserts = {};
});

afterAll(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  await h.stop();
});

describe("téléphone coupé pendant l'attente de l'accusé", () => {
  it("deux réponses tapées pendant la coupure, retour lent : les deux jugées au retour, une fois chacune", async () => {
    const { tv, regie } = await ouvrir();
    const alice = await joueur("alice");
    await joueur("bob");
    regie.socket.emit("salon_start");
    await tv.attend("salon_round_start");
    tv.socket.emit("salon_music_ready");
    await alice.attend("salon_timer_started");

    const s = alice.socket;
    s.disconnect();
    const opts = { attente: 100, protocole: PROTOCOL };
    envoyer(s, "salon_submit_guess", { guess: "pas ça du tout" }, opts);
    envoyer(s, "salon_submit_guess", { guess: "toujours pas" }, opts);
    // Plusieurs délais dépassés coupé, puis reconnecté sans place
    await pause(400);
    s.on("connect", () =>
      setTimeout(
        () =>
          s.emit("salon_join_player", {
            code: h.code,
            username: "alice",
            token: alice.moi.token,
          }),
        500,
      ),
    );
    s.connect();
    await alice.attend("salon_joined", 2);
    await alice.attend("salon_feedback", 2);
    await pause(600);
    expect(alice.de("salon_feedback")).toHaveLength(2);
    expect(alice.de("salon_feedback")[0]).toMatchObject({ correct: false });
  });
});
