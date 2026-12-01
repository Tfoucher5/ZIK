import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// Pas de base en test : les instantanés sont couverts par snapshot.test.js
vi.mock("../snapshot.js", () => ({
  saveSnapshot: async () => {},
  freezeAndSaveAll: async () => {},
  purgeSnapshots: async () => {},
  dropSnapshot: async () => {},
  restoreSalon: async () => {},
}));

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
    rpc: async () => ({ error: null }),
    from: () => ({ insert: () => ({ then: (r) => r({ error: null }) }) }),
  }),
}));
vi.mock("../../game/audio.js", () => ({
  validPreviewUrl: () => null,
}));
vi.mock("../../../services/music/deezer.js", () => ({
  fetchDeezerTrackPreview: async () => null,
  deezerPreviewMatch: async () => null,
}));

const { salonRooms } = await import("../../../state.js");
const { registerSalon } = await import("../index.js");

const CODE = "NUIT01";
const CLE = "cle-admin";

const joueur = (username, socketId, score, night) => ({
  username,
  socketId,
  score,
  night,
  foundArtist: false,
  foundTitle: false,
  foundFeats: [],
  foundExtras: [],
  team: null,
  stats: { found: 0, first: 0 },
  token: `tok-${username}`,
  _lastGuessAt: 0,
});

function salonAuPodium() {
  salonRooms[CODE] = {
    code: CODE,
    adminKey: CLE,
    pro: true,
    hostUserId: null,
    settings: { maxRounds: 10, roundDuration: 30, playlistIds: [] },
    players: {
      Camille: joueur("Camille", "tel1", 120, 300),
      Mehdi: joueur("Mehdi", "tel2", 80, 200),
    },
    banned: new Set(),
    nightGames: 1,
    game: {
      phase: "gameover",
      currentRound: 0,
      sessionPlaylist: [],
      fullPlaylist: [],
      history: [],
    },
  };
  return salonRooms[CODE];
}

// io qui enregistre : écrans et régie d'un côté, téléphone de Camille de l'autre
function harnais() {
  const envoyes = [];
  const rooms = new Map([[`salon:players:${CODE}`, new Set(["tel1"])]]);
  const tel = {
    salonUsername: "Camille",
    emit: (ev, d) => envoyes.push({ vers: "tel", ev, d }),
  };
  let onConnection = null;
  const io = {
    on: (evt, fn) => {
      if (evt === "connection") onConnection = fn;
    },
    to: (cible) => ({
      emit: (ev, d) => envoyes.push({ vers: [].concat(cible), ev, d }),
    }),
    sockets: { adapter: { rooms }, sockets: new Map([["tel1", tel]]) },
  };
  registerSalon(io);
  const regie = {
    id: "regie",
    handlers: {},
    on(evt, fn) {
      this.handlers[evt] = fn;
    },
    emit() {},
    join(r) {
      if (!rooms.has(r)) rooms.set(r, new Set());
      rooms.get(r).add("regie");
    },
    leave() {},
  };
  onConnection(regie);
  regie.handlers.salon_join_control({ code: CODE, key: CLE });
  envoyes.length = 0;
  return {
    envoyes,
    corrige: (p) => regie.handlers.salon_adjust_score(p),
    suivants: () => vi.advanceTimersByTime(1100),
  };
}

const nuit = (envoyes) => envoyes.filter((e) => e.ev === "salon_night");

describe("correction de points au podium : la soirée suit", () => {
  let salon, h;

  beforeEach(() => {
    vi.useFakeTimers();
    for (const k of Object.keys(salonRooms)) delete salonRooms[k];
    salon = salonAuPodium();
    h = harnais();
  });
  afterEach(() => vi.useRealTimers());

  it("ajoute la correction au cumul, plusieurs fois de suite", () => {
    h.corrige({ username: "Camille", delta: 50 });
    expect(salon.players.Camille.night).toBe(350);
    h.corrige({ username: "Camille", score: 0 });
    expect(salon.players.Camille.night).toBe(180);
    expect(salon.players.Mehdi.night).toBe(200);
  });

  it("le cumul ne descend pas sous zéro", () => {
    salon.players.Camille.night = 50;
    h.corrige({ username: "Camille", score: 0 });
    expect(salon.players.Camille.night).toBe(0);
  });

  it("écrans et régie reçoivent le classement complet, le téléphone sa place", () => {
    h.corrige({ username: "Camille", delta: 50 });
    const [staff, tel] = [
      nuit(h.envoyes).find((e) => e.vers !== "tel"),
      nuit(h.envoyes).find((e) => e.vers === "tel"),
    ];
    expect(staff.vers).toEqual([`salon:screens:${CODE}`, `salon:ctrl:${CODE}`]);
    expect(staff.d.night.players[0]).toMatchObject({
      username: "Camille",
      score: 350,
    });
    expect(tel.d.night.players).toBeUndefined();
    expect(tel.d.night.ranking.me).toBeDefined();
  });

  it("clics en rafale : un envoi par seconde, le dernier état part", () => {
    h.corrige({ username: "Camille", delta: 10 });
    h.corrige({ username: "Camille", delta: 10 });
    h.corrige({ username: "Camille", delta: 10 });
    expect(nuit(h.envoyes)).toHaveLength(2);
    h.suivants();
    const staff = nuit(h.envoyes).filter((e) => e.vers !== "tel");
    expect(staff).toHaveLength(2);
    expect(staff.at(-1).d.night.players[0].score).toBe(330);
  });

  it("podium final affiché : il est renvoyé à jour", () => {
    salon.finale = true;
    h.corrige({ username: "Camille", delta: 50 });
    const ev = h.envoyes.find(
      (e) => e.ev === "salon_evening" && e.vers !== "tel",
    );
    expect(ev.d.finale.players[0].score).toBe(350);
  });

  it("sans podium final, pas de salon_evening", () => {
    h.corrige({ username: "Camille", delta: 50 });
    expect(h.envoyes.some((e) => e.ev === "salon_evening")).toBe(false);
  });

  it("en pleine partie, le cumul attend la fin de partie", () => {
    salon.game.phase = "round";
    h.corrige({ username: "Camille", delta: 50 });
    expect(salon.players.Camille.night).toBe(300);
    expect(nuit(h.envoyes)).toHaveLength(0);
  });

  it("revanche en lancement : la correction ne compte qu'à sa fin", () => {
    salon.game._starting = true;
    h.corrige({ username: "Camille", delta: 50 });
    expect(salon.players.Camille.night).toBe(300);
  });

  it("soirée remise à zéro : rien n'entre dans la suivante", () => {
    salon.nightGames = 0;
    h.corrige({ username: "Camille", delta: 50 });
    expect(salon.players.Camille.night).toBe(300);
  });
});
