import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { arm, disarm } from "../alarms.js";

const m = vi.hoisted(() => ({
  updates: [],
  byId: vi.fn(),
  byName: vi.fn(),
  settings: vi.fn(),
}));

vi.mock("../snapshot.js", () => ({
  saveSnapshot: async () => {},
  freezeAndSaveAll: async () => {},
  purgeSnapshots: async () => {},
  dropSnapshot: async () => {},
  restoreSalon: async () => {},
}));
vi.mock("../persist.js", () => ({
  recordSalonGameEnd: () => {},
  recordSalonGameStart: () => {},
  recordSalonPlayers: () => {},
}));
vi.mock("../../../config.js", () => ({
  supabase: {},
  getAdminClient: () => {
    const sb = {
      rpc: () => ({ then: () => {} }),
      from: () => ({
        update: (fields) => ({
          eq: () => {
            m.updates.push(fields);
            return Promise.resolve({ error: null });
          },
        }),
      }),
    };
    sb.schema = () => sb;
    return sb;
  },
}));
vi.mock("../../../services/music/deezer.js", () => ({
  fetchDeezerTrackPreview: m.byId,
  deezerPreviewMatch: m.byName,
}));
vi.mock("../../../services/music/trackIssues.js", () => ({
  reportTrackIssue: () => {},
  DEFAULT_VIDEO_SETTINGS: { exclude: [], minStart: 15 },
  getVideoSettings: () => m.settings(),
  pickStart: () => 20,
}));
vi.mock("../../game/audio.js", () => ({
  validPreviewUrl: (u) => (u?.startsWith("https://cdn/") ? u : null),
}));

const { salonRooms } = await import("../../../state.js");
const { registerSalon } = await import("../index.js");
const { pauseGame, resumeGame, revealRound, cleanupNow, startTimer } =
  await import("../timers.js");
const { CODE, makeIo, makeSocket, salonDeTest } =
  await import("./salonHarness.js");

const URL_A = "https://cdn/a.mp3";

beforeEach(() => {
  m.updates = [];
  m.byId.mockReset().mockResolvedValue(null);
  m.byName.mockReset().mockResolvedValue(null);
  m.settings.mockReset().mockResolvedValue({ exclude: [], minStart: 15 });
  salonDeTest();
});
afterEach(() => {
  clearInterval(salonRooms[CODE]?.game.interval);
  if (salonRooms[CODE]?.game) disarm(salonRooms[CODE].game, "musicReady");
  clearTimeout(salonRooms[CODE]?._cleanupTimer);
  vi.useRealTimers();
  delete salonRooms[CODE];
});

// Extrait de repli d'une vidéo bloquée, pendant une pause ou contre le filet
// « musique prête » (suite de sansYoutube.test.js)
describe("extrait d'une vidéo bloquée en pleine manche", () => {
  const sousLaPause = async () => {
    const h = makeIo();
    registerSalon(h.io);
    const ecran = makeSocket("ecran", h.rooms);
    h.connecte(ecran);
    ecran.salonRole = "screen";
    ecran.salonCode = CODE;
    ecran.salonAdmin = CODE;
    const track = { id: "t1", title: "T", artist: "A", external_id: "12" };
    Object.assign(salonRooms[CODE].game, {
      phase: "round",
      currentTrack: track,
      currentVideo: { id: "v1", start: 0 },
    });
    m.byId.mockResolvedValue(URL_A);
    pauseGame(CODE, h.io);
    await ecran.handlers.salon_video_failed({ videoId: "v1" });
    return h;
  };
  const envois = (h) =>
    h.emissions
      .filter((e) => ["salon_use_audio", "salon_round_end"].includes(e.event))
      .map((e) => e.event);

  it("vidéo bloquée sous la pause : l'extrait part à la reprise, pas avant", async () => {
    const h = await sousLaPause();
    expect(envois(h)).toEqual([]);
    expect(salonRooms[CODE].game.currentVideo.id).toBe(URL_A);

    resumeGame(CODE, h.io);
    const audio = h.emissions.filter((e) => e.event === "salon_use_audio");
    expect(audio.map((e) => e.payload)).toEqual([{ audioUrl: URL_A }]);
    disarm(salonRooms[CODE].game, "musicReady");
  });

  it("vidéo bloquée sous la pause puis « Révéler » : la TV a l'extrait avant la fin de manche", async () => {
    const h = await sousLaPause();
    revealRound(CODE, "Révélé", h.io);
    expect(envois(h)).toEqual(["salon_use_audio", "salon_round_end"]);
  });

  const manche = (currentVideo, etat = {}) => {
    const h = makeIo();
    registerSalon(h.io);
    Object.assign(salonRooms[CODE].game, {
      phase: "round",
      currentTrack: { id: "t1", title: "T", artist: "A" },
      currentVideo,
      ...etat,
    });
    return h;
  };
  const VIDEO = { id: "v1", start: 0 };
  const EXTRAIT = { id: URL_A, start: 0, audio: true };

  it("reprise d'une manche vidéo pas commencée : la vidéo reste, pas d'extrait", () => {
    const h = manche(VIDEO);
    pauseGame(CODE, h.io);
    resumeGame(CODE, h.io);
    revealRound(CODE, "Révélé", h.io);
    expect(envois(h)).toEqual(["salon_round_end"]);
  });

  it("extrait déjà joué (chrono lancé) : la reprise ne le relance pas de zéro", () => {
    const h = manche(EXTRAIT, {
      timerActive: true,
      endsAt: Date.now() + 9000,
    });
    pauseGame(CODE, h.io);
    resumeGame(CODE, h.io);
    expect(envois(h)).toEqual([]);
    cleanupNow(CODE, h.io);
  });

  it.each([
    ["manche vidéo pas commencée, révélée sous la pause", VIDEO, {}, true],
    [
      "extrait déjà joué (chrono lancé), révélé sous la pause",
      EXTRAIT,
      { timerActive: true, endsAt: Date.now() + 9000 },
      true,
    ],
    ["extrait sans pause, révélé", EXTRAIT, {}, false],
  ])("%s : aucun extrait renvoyé", (_, video, etat, pause) => {
    const h = manche(video, etat);
    if (pause) pauseGame(CODE, h.io);
    revealRound(CODE, "Révélé", h.io);
    expect(envois(h)).toEqual(["salon_round_end"]);
  });

  it("filet « musique prête » échu pendant l'attente de l'extrait : il repart de zéro, pas de chrono avant la TV", async () => {
    vi.useFakeTimers();
    const h = makeIo();
    registerSalon(h.io);
    const ecran = makeSocket("ecran", h.rooms);
    h.connecte(ecran);
    Object.assign(ecran, {
      salonRole: "screen",
      salonCode: CODE,
      salonAdmin: CODE,
    });
    const game = salonRooms[CODE].game;
    Object.assign(game, {
      phase: "round",
      currentTrack: { id: "t1", title: "T", artist: "A", external_id: "12" },
      currentVideo: { id: "v1", start: 0 },
    });
    // Filet armé au début de la manche, vidéo ratée à 8 s, extrait à 13 s
    arm(game, "musicReady", 12000, () => startTimer(CODE, h.io));
    await vi.advanceTimersByTimeAsync(8000);
    m.byId.mockImplementation(
      () => new Promise((r) => setTimeout(() => r(URL_A), 5000)),
    );
    const echec = ecran.handlers.salon_video_failed({ videoId: "v1" });
    await vi.advanceTimersByTimeAsync(5000);
    await echec;
    const chrono = () =>
      h.emissions.filter((e) => e.event === "salon_timer_started");
    expect(envois(h)).toEqual(["salon_use_audio"]);
    expect(chrono()).toEqual([]);
    await vi.advanceTimersByTimeAsync(11999);
    expect(chrono()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(chrono()).toHaveLength(1);
    cleanupNow(CODE, h.io);
  });
});
