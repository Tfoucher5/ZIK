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
const { startNextRound } = await import("../rounds.js");
const { supportSkip } = await import("../admin.js");
const { registerSalon } = await import("../index.js");
const { serializeSalon, reviveSalon, resumeAfterRestart } =
  await vi.importActual("../snapshot.js");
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

// Manche lancée, puis la TV signale que ni la vidéo ni l'extrait ne jouent :
// un autre titre est cherché pendant que la phase reste « round »
async function titreRemplace(enVol = false) {
  const game = salonRooms[CODE].game;
  await startNextRound(CODE, h.io);
  const libere = enVol ? enAttente() : null;
  game.currentVideo.audio = true;
  await tv.handlers.salon_video_failed({ videoId: game.currentVideo.id });
  return { game, libere };
}

describe("pause pendant le remplacement d'un titre en pleine manche", () => {
  it("recherche en cours : la reprise lance le titre de réserve", async () => {
    const { game, libere } = await titreRemplace(true);
    expect(game.phase).toBe("round");
    await tv.handlers.salon_pause();
    libere();
    await vi.advanceTimersByTimeAsync(10);
    expect(manches()).toHaveLength(1);
    expect(game.currentRound).toBe(1);

    await tv.handlers.salon_resume();
    await vi.advanceTimersByTimeAsync(10);
    expect(manches()).toHaveLength(2);
    expect(game).toMatchObject({ phase: "round", currentRound: 2 });
    expect(game.history).toHaveLength(1);
  });

  it("panne vidéo : la reprise relance la manche au lieu d'armer le filet", async () => {
    salonRooms[CODE].game.skipStreak = 3;
    const { game } = await titreRemplace();
    expect(game.videoOutage).toBe(true);
    await tv.handlers.salon_pause();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(manches()).toHaveLength(1);

    await tv.handlers.salon_resume();
    await vi.advanceTimersByTimeAsync(10);
    expect(manches()).toHaveLength(2);
    expect(game).toMatchObject({ phase: "round", currentRound: 2 });
    // Le filet de 12 s démarre le chrono de la manche relancée, pas d'une
    // manche annulée
    await vi.advanceTimersByTimeAsync(12_000);
    expect(game.timerActive).toBe(true);
    expect(game.history).toHaveLength(1);
  });

  it("manche tenue : ni « Révéler » ni « Passer » du support", async () => {
    const { game, libere } = await titreRemplace(true);
    await tv.handlers.salon_pause();
    libere();
    await vi.advanceTimersByTimeAsync(10);
    salonRooms[CODE].pro = true;
    await tv.handlers.salon_reveal();
    expect(game.history).toHaveLength(1);
    expect(() => supportSkip(CODE)).toThrow();
    expect(game).toMatchObject({ phase: "round", paused: true, held: true });
  });
});

describe("manche tenue et redémarrage du serveur", () => {
  for (const manualNext of [false, true])
    it(`la reprise relance la manche (suivant manuel : ${manualNext})`, async () => {
      salonRooms[CODE].settings.manualNext = manualNext;
      const libere = enAttente();
      const enCours = startNextRound(CODE, h.io);
      await tv.handlers.salon_pause();
      libere();
      await enCours;
      const data = JSON.parse(JSON.stringify(serializeSalon(salonRooms[CODE])));
      expect(data.game.held).toBe(true);
      salonRooms[CODE] = reviveSalon(data, null);
      const game = salonRooms[CODE].game;
      expect(game).toMatchObject({
        paused: true,
        held: true,
        phase: "summary",
      });

      await tv.handlers.salon_resume();
      await vi.advanceTimersByTimeAsync(3000);
      expect(manches()).toHaveLength(1);
      expect(game).toMatchObject({ phase: "round", currentRound: 2 });
    });

  // Trouvé par le test de modèle : la manche ratée gardait la phase « round »
  // sans chrono ni minuteur, plus rien ne la relançait
  it("panne en attente : la partie repart après le redémarrage", async () => {
    salonRooms[CODE].game.skipStreak = 3;
    const avant = (await titreRemplace()).game;
    const data = JSON.parse(JSON.stringify(serializeSalon(salonRooms[CODE])));
    // Le vieux serveur est arrêté : son nouvel essai ne partira jamais
    disarmAll(avant);
    salonRooms[CODE] = reviveSalon(data, null);
    const game = salonRooms[CODE].game;
    expect(game).toMatchObject({ phase: "summary", currentRound: 1 });

    resumeAfterRestart(salonRooms[CODE], h.io);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(manches()).toHaveLength(2);
    expect(game).toMatchObject({ phase: "round", currentRound: 2 });
    expect(game.history).toHaveLength(1);
  });
});
