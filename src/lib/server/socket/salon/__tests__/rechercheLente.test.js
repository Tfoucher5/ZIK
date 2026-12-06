import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { disarmAll } from "../alarms.js";

const m = vi.hoisted(() => ({ settings: vi.fn() }));

vi.mock("../snapshot.js", () => ({
  saveSnapshot: async () => {},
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
  getAdminClient: () => ({}),
}));
vi.mock("../../../services/music/deezer.js", () => ({
  fetchDeezerTrackPreview: async () => null,
  deezerPreviewMatch: async () => null,
}));
vi.mock("../../../services/music/trackIssues.js", () => ({
  reportTrackIssue: () => {},
  DEFAULT_VIDEO_SETTINGS: { exclude: [], minStart: 15 },
  getVideoSettings: () => m.settings(),
  pickStart: () => 20,
}));
vi.mock("../../../services/admin/alerts.js", () => ({
  alertAdminsSafe: () => {},
}));

const { salonRooms, setIO } = await import("../../../state.js");
const { startNextRound, skipTrack, checkEveryoneDone } =
  await import("../rounds.js");
const { supportSkip } = await import("../admin.js");
const { applySettings } = await import("../rooms.js");
const { registerSalon } = await import("../index.js");
const { CODE, CLE, makeIo, makeSocket, salonDeTest } =
  await import("./salonHarness.js");

const titres = ["a", "b", "c", "d", "e"].map((id) => ({
  id,
  title: id,
  youtube_id: `v${id}`,
}));

let h, tv;
const manches = () =>
  h.emissions.filter(
    (e) =>
      e.event === "salon_round_start" &&
      e.cibles.includes(`salon:screens:${CODE}`),
  );
const enAttente = () => {
  let libere;
  m.settings.mockReturnValueOnce(new Promise((r) => (libere = r)));
  return () => libere({ exclude: [], minStart: 15 });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  salonDeTest();
  Object.assign(salonRooms[CODE].game, {
    phase: "summary",
    currentRound: 1,
    history: [{ answer: "x" }],
    fullPlaylist: titres,
    sessionPlaylist: [...titres],
  });
  salonRooms[CODE].settings.showAnswerDuration = 5;
  h = makeIo();
  setIO(h.io);
  registerSalon(h.io);
  tv = makeSocket("tv", h.rooms);
  h.connecte(tv);
  tv.handlers.salon_join_host({ code: CODE, key: CLE });
  m.settings.mockReset().mockResolvedValue({ exclude: [], minStart: 15 });
});
afterEach(() => {
  const g = salonRooms[CODE]?.game;
  clearInterval(g?.interval);
  if (g) disarmAll(g);
  clearTimeout(salonRooms[CODE]?._cleanupTimer);
  vi.useRealTimers();
  setIO(null);
  delete salonRooms[CODE];
});

// Trouvés par le test de modèle avec une recherche de titre lente (jusqu'à
// 5 s sur un repli Deezer) : rien ne doit jouer, révéler ou relancer une
// manche dont le média se cherche encore
async function titreRemplace(enVol = false) {
  const game = salonRooms[CODE].game;
  await startNextRound(CODE, h.io);
  const libere = enVol ? enAttente() : null;
  game.currentVideo.audio = true;
  await tv.handlers.salon_video_failed({ videoId: game.currentVideo.id });
  return { game, libere };
}
const rounds = () => manches().map((e) => e.payload.round);

describe("pendant la recherche d'un titre", () => {
  it("un second « Lancer » ne remet pas la partie à zéro", async () => {
    const game = salonRooms[CODE].game;
    Object.assign(game, { phase: "lobby", currentRound: 0, history: [] });
    const libere = enAttente();
    await tv.handlers.salon_start();
    expect(game._resolving).toBeTruthy();
    await tv.handlers.salon_start();
    libere();
    await vi.advanceTimersByTimeAsync(10);
    expect(rounds()).toEqual([1]);
    expect(game.currentRound).toBe(1);
  });

  it("le remplaçant cherché : vidéo ratée répétée, révéler et passer ignorés", async () => {
    salonRooms[CODE].pro = true;
    const { game, libere } = await titreRemplace(true);
    const rate = manches()[0].payload.videoId;
    await tv.handlers.salon_video_failed({ videoId: rate });
    await tv.handlers.salon_reveal();
    expect(() => supportSkip(CODE)).toThrow("recherche");
    await tv.handlers.salon_music_ready();
    expect(game).toMatchObject({ currentRound: 2, timerActive: false });
    expect(game.history).toHaveLength(1);
    expect(rounds()).toEqual([2]);
    libere();
    await vi.advanceTimersByTimeAsync(10);
    expect(rounds()).toEqual([2, 2]);
    expect(game.currentRound).toBe(2);
  });

  it("un réglage changé n'arme pas un second décompte", async () => {
    const game = salonRooms[CODE].game;
    const libere = enAttente();
    const enCours = startNextRound(CODE, h.io);
    applySettings(CODE, { roundDuration: 20 }, h.io, () => true);
    expect(game.timers).toEqual([]);
    libere();
    await enCours;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(rounds()).toEqual([2]);
  });
});

describe("titre remplacé pendant une pause", () => {
  it("le remplaçant part à la reprise, pas sous la pause", async () => {
    const game = salonRooms[CODE].game;
    await startNextRound(CODE, h.io);
    await tv.handlers.salon_pause();
    game.currentVideo.audio = true;
    await tv.handlers.salon_video_failed({ videoId: game.currentVideo.id });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(rounds()).toEqual([2]);
    expect(game).toMatchObject({ held: true, currentRound: 1 });

    await tv.handlers.salon_resume();
    await vi.advanceTimersByTimeAsync(10);
    expect(rounds()).toEqual([2, 2]);
    expect(game).toMatchObject({ phase: "round", currentRound: 2 });
  });

  it("une seule manche part quand un décompte et un nouvel essai attendent", async () => {
    const game = salonRooms[CODE].game;
    game.skipStreak = 3;
    await startNextRound(CODE, h.io);
    game.currentVideo.audio = true;
    await tv.handlers.salon_video_failed({ videoId: game.currentVideo.id });
    expect(game.timers.map((t) => t.type)).toEqual(["outage"]);
    // Décompte de 15 s armé par le réglage, nouvel essai à 10 s
    game.phase = "summary";
    salonRooms[CODE].settings.showAnswerDuration = 15;
    applySettings(CODE, { roundDuration: 20 }, h.io, () => true);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(rounds()).toEqual([2, 2]);
    expect(game.currentRound).toBe(2);
  });

  it("deux signaux de vidéo ratée en vol : un seul remplaçant", async () => {
    const game = salonRooms[CODE].game;
    await startNextRound(CODE, h.io);
    await tv.handlers.salon_pause();
    const videoId = game.currentVideo.id;
    await Promise.all([
      tv.handlers.salon_video_failed({ videoId }),
      tv.handlers.salon_video_failed({ videoId }),
    ]);
    expect(game).toMatchObject({ held: true, currentRound: 1, skipStreak: 1 });
    await tv.handlers.salon_resume();
    await vi.advanceTimersByTimeAsync(10);
    expect(rounds()).toEqual([2, 2]);
  });

  it("manche tenue : « tout le monde a répondu » ne la clôt pas", async () => {
    const salon = salonRooms[CODE];
    const game = salon.game;
    salon.settings.answerMode = "multiple";
    await startNextRound(CODE, h.io);
    salon.players.Ana = { username: "Ana", score: 0, _fullFoundCounted: true };
    game.paused = true;
    skipTrack(CODE, h.io);
    checkEveryoneDone(CODE, h.io);
    expect(game).toMatchObject({ held: true, phase: "round" });
    expect(game.history).toHaveLength(1);
  });

  it("buzz en attente sur une manche tenue : jugé sans compter", async () => {
    const salon = salonRooms[CODE];
    const game = salon.game;
    salon.pro = true;
    salon.settings.answerMode = "buzzer";
    const tel = makeSocket("tel", h.rooms);
    h.connecte(tel);
    await tel.handlers.salon_join_player({ code: CODE, username: "Ana" });
    await startNextRound(CODE, h.io);
    await tv.handlers.salon_music_ready();
    await tel.handlers.salon_buzz({});
    expect(game.buzzer?.username).toBe("Ana");
    // La réponse de Deezer arrive : plus d'extrait, le titre est remplacé
    skipTrack(CODE, h.io);
    expect(game).toMatchObject({ held: true, paused: true });

    const avant = h.emissions.length;
    await tv.handlers.salon_buzz_judge({ correct: true });
    const emis = h.emissions.slice(avant).map((e) => e.event);
    expect(emis).toEqual(["salon_buzz_result"]);
    expect(game.buzzer).toBeNull();
    expect(salon.players.Ana.score).toBe(0);
    expect(game.history).toHaveLength(1);
    await tv.handlers.salon_resume();
    await vi.advanceTimersByTimeAsync(10);
    expect(rounds()).toEqual([2, 2]);
  });

  it("panne sous la pause : rien ne part avant la reprise", async () => {
    const game = salonRooms[CODE].game;
    game.skipStreak = 3;
    await startNextRound(CODE, h.io);
    await tv.handlers.salon_pause();
    game.currentVideo.audio = true;
    await tv.handlers.salon_video_failed({ videoId: game.currentVideo.id });
    expect(game.timers).toEqual([]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(rounds()).toEqual([2]);
    await tv.handlers.salon_resume();
    await vi.advanceTimersByTimeAsync(10);
    expect(rounds()).toEqual([2, 2]);
  });
});
