import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// Pas de base en test : les instantanés sont couverts par snapshot.test.js
vi.mock("../snapshot.js", () => ({
  saveSnapshot: vi.fn(async () => {}),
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
const {
  salonLiveState,
  supportPause,
  supportResume,
  supportSkip,
  supportKick,
  supportGiftPro,
  supportSettings,
} = await import("../admin.js");
const { departPlayer, closeDeparted } = await import("../departed.js");
const { saveSnapshot } = await import("../snapshot.js");

const CODE = "AIDE01";

function makeIo() {
  const rooms = new Map();
  const emissions = [];
  const io = {
    on: () => {},
    to: (cible) => ({
      emit: (event, payload) =>
        emissions.push({ cibles: [].concat(cible), event, payload }),
    }),
    sockets: { adapter: { rooms }, sockets: new Map() },
  };
  return { io, rooms, emissions };
}

function joueur(username, score, extra = {}) {
  return {
    username,
    socketId: null,
    score,
    foundArtist: false,
    foundTitle: false,
    foundFeats: [],
    foundExtras: [],
    _fullFoundCounted: false,
    team: null,
    stats: { found: 0, first: 0 },
    token: `tok-${username}`,
    ...extra,
  };
}

function salonDeTest(phase = "round") {
  salonRooms[CODE] = {
    code: CODE,
    adminKey: "cle",
    pro: false,
    hostUserId: null,
    settings: {
      maxRounds: 10,
      roundDuration: 30,
      showAnswerDuration: 7,
      manualNext: true,
      answerMode: "free",
      playlistIds: ["p1", "p2"],
    },
    players: {
      Camille: joueur("Camille", 12),
      Mehdi: joueur("Mehdi", 30, { _disconnected: true }),
    },
    banned: new Set(),
    game: {
      phase,
      currentRound: 3,
      sessionPlaylist: [],
      fullPlaylist: [{}, {}, {}],
      currentTrack: {
        id: "t1",
        artist: "Daft Punk",
        title: "One More Time",
        cover: null,
        featArtists: [],
      },
      currentVideo: { id: "vid", start: 40 },
      interval: null,
      timers: [],
      timerValue: 18,
      timerActive: true,
      startTime: Date.now(),
      history: [],
      played: [],
      paused: false,
    },
  };
}

const vus = (h, event) => h.emissions.filter((e) => e.event === event);

describe("dépannage d'un salon depuis l'admin", () => {
  let h;

  beforeEach(() => {
    vi.useFakeTimers();
    for (const k of Object.keys(salonRooms)) delete salonRooms[k];
    salonDeTest();
    h = makeIo();
    registerSalon(h.io);
  });

  afterEach(() => vi.useRealTimers());

  it("décrit l'état en direct du salon", () => {
    h.rooms.set(`salon:ctrl:${CODE}`, new Set(["regie"]));
    const s = salonLiveState(CODE);
    expect(s).toMatchObject({
      code: CODE,
      pro: false,
      phase: "round",
      round: 3,
      // Pile vide : la partie s'arrête à la manche en cours, comme le dit la régie
      rounds: 3,
      timer: 18,
      screens: 0,
      controls: 1,
      hostConnected: true,
      players: 2,
      playlistIds: ["p1", "p2"],
      trackCount: 3,
      track: { id: "t1", title: "One More Time" },
      video: { id: "vid", start: 40 },
    });
    expect(s.roster.map((p) => [p.username, p.offline])).toEqual([
      ["Mehdi", true],
      ["Camille", false],
    ]);
    // Sprint : la manche dure la moitié
    const salon = salonRooms[CODE];
    expect(salonLiveState(CODE).timerMax).toBe(salon.settings.roundDuration);
    salon.game.timerMax = 15;
    expect(salonLiveState(CODE).timerMax).toBe(15);
  });

  it("montre les partis, les titres joués, les téléphones et le journal", () => {
    const salon = salonRooms[CODE];
    h.rooms.set(`salon:players:${CODE}`, new Set(["tel1"]));
    salon.game.history = [{ answer: "Daft Punk - Da Funk", cover: null }];
    salon.game.videoOutage = true;
    departPlayer(salon, "Mehdi");
    supportKick(CODE, "Camille");
    const s = salonLiveState(CODE);
    expect(s).toMatchObject({ phones: 1, outage: true });
    expect(s.history).toEqual(["Daft Punk - Da Funk"]);
    expect(s.roster).toEqual([
      expect.objectContaining({ username: "Mehdi", left: true }),
    ]);
    expect(s.journal.map((e) => e.text)).toEqual([
      "Camille retiré de la soirée",
      "Mehdi est parti",
    ]);
  });

  it("classement : les partis d'une partie précédente n'y sont plus", () => {
    const salon = salonRooms[CODE];
    salon.players.Mehdi.night = 1;
    salon.players.Mehdi.score = 900;
    departPlayer(salon, "Mehdi");
    expect(salonLiveState(CODE).roster[0]).toMatchObject({
      username: "Mehdi",
      left: true,
    });
    closeDeparted(salon);
    expect(salonLiveState(CODE).roster.map((p) => p.username)).toEqual([
      "Camille",
    ]);
  });

  it("renvoie null pour un salon inconnu", () => {
    expect(salonLiveState("NOPE00")).toBeNull();
  });

  it("met en pause puis relance la partie", () => {
    supportPause(CODE);
    expect(salonRooms[CODE].game.paused).toBe(true);
    expect(() => supportPause(CODE)).toThrow();
    supportResume(CODE);
    expect(salonRooms[CODE].game.paused).toBe(false);
    expect(vus(h, "salon_paused").map((e) => e.payload.paused)).toEqual([
      true,
      false,
    ]);
  });

  it("refuse la pause hors d'une partie", () => {
    salonRooms[CODE].game.phase = "lobby";
    expect(() => supportPause(CODE)).toThrow();
  });

  it("passe le titre en révélant la réponse", () => {
    expect(supportSkip(CODE)).toBe("revealed");
    expect(salonRooms[CODE].game.phase).toBe("summary");
    expect(vus(h, "salon_round_end")[0].payload.reason).toMatch(/support/);
  });

  it("musique de film : la révélation porte le film en réponse principale", () => {
    salonRooms[CODE].game.currentTrack.extraAnswers = [
      { label: "Personnage", value: "Maui", work: false },
      { label: "Film", value: "Vaiana", work: true },
    ];
    supportSkip(CODE);
    const [fin] = vus(h, "salon_round_end");
    expect(fin.payload.work).toEqual({ label: "Film", value: "Vaiana" });
    expect(fin.payload.answer).toMatch(/Daft Punk/);
  });

  it("lance la suite quand la réponse est affichée", () => {
    salonRooms[CODE].game.phase = "summary";
    expect(supportSkip(CODE)).toBe("next");
    // Plus aucun titre en réserve : la partie se termine
    expect(salonRooms[CODE].game.phase).toBe("gameover");
  });

  it("retire un joueur et le bannit pour la soirée", () => {
    supportKick(CODE, "Camille");
    expect(salonRooms[CODE].players.Camille).toBeUndefined();
    expect(salonRooms[CODE].banned.has("camille")).toBe(true);
    expect(() => supportKick(CODE, "Inconnu")).toThrow();
  });

  it("offre le Pro, le sauvegarde et prévient la régie et la TV", () => {
    saveSnapshot.mockClear();
    supportGiftPro(CODE);
    expect(salonRooms[CODE].pro).toBe(true);
    // Un redémarrage ne doit pas reprendre le Pro offert
    expect(saveSnapshot).toHaveBeenCalledWith(salonRooms[CODE]);
    expect(salonLiveState(CODE).proGift).toBe(true);
    expect(vus(h, "salon_pro")[0].cibles).toEqual([
      `salon:screens:${CODE}`,
      `salon:ctrl:${CODE}`,
    ]);
    expect(() => supportGiftPro(CODE)).toThrow();
  });

  it("change les réglages comme la régie, sans barrière Pro", () => {
    supportSettings(CODE, { roundDuration: 45, maxRounds: 15, teamCount: 4 });
    const s = salonRooms[CODE].settings;
    expect(s.roundDuration).toBe(45);
    expect(s.maxRounds).toBe(15);
    // Équipes et mode de réponse attendent la fin de la partie
    expect(s.teams).toBeUndefined();
    expect(vus(h, "salon_settings")).toHaveLength(1);
  });

  it("change les équipes et le mode de réponse entre deux parties", () => {
    salonRooms[CODE].game.phase = "lobby";
    supportSettings(CODE, { answerMode: "multiple", teamCount: 4 });
    const s = salonRooms[CODE].settings;
    expect(s.answerMode).toBe("multiple");
    expect(s.teams).toHaveLength(4);
  });

  it("refuse d'agir sur un salon fermé", () => {
    expect(() => supportPause("NOPE00")).toThrow(/plus en cours/);
  });
});
