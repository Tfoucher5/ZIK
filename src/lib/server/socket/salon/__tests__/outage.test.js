import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// Pas de base en test : les instantanés sont couverts par snapshot.test.js
vi.mock("../../game/audio.js", () => ({
  validPreviewUrl: (u) => u ?? null,
}));
vi.mock("../../../services/music/deezer.js", () => ({
  fetchDeezerTrackPreview: async () => null,
  deezerPreviewMatch: async () => null,
}));
vi.mock("../snapshot.js", () => ({
  saveSnapshot: async () => {},
  freezeAndSaveAll: async () => {},
  purgeSnapshots: async () => {},
  dropSnapshot: async () => {},
  restoreSalon: async () => {},
}));

// Rejoue l'incident du 30/10 : toutes les recherches de vidéo échouent
let panne = false;
const alertes = [];
vi.mock("../persist.js", () => ({ recordSalonGameEnd: () => {} }));
vi.mock("../../../services/music/trackIssues.js", () => ({
  reportTrackIssue: () => {},
}));
vi.mock("../../../services/admin/alerts.js", () => ({
  alertAdminsSafe: (kind, payload) => alertes.push(payload),
}));
let recherches = 0;
vi.mock("../tracks.js", () => ({
  mediaOf: (t) => ({ trackId: t.id }),
  buildSessionPlaylist: () => [],
  currentTrackInfo: () => null,
  forgetVideo: () => {},
  knownVideo: async (t) => {
    recherches++;
    if (panne) throw new Error("fetch failed");
    return { video: { id: `v-${t.title}` }, safeStart: 0 };
  },
}));

const { salonRooms, setIO } = await import("../../../state.js");
const { startNextRound, skipTrack, checkEveryoneDone } =
  await import("../rounds.js");
const { checkSession, findVideo } = await import("../media.js");
const { refusedIn } = await import("../phases.js");
const { startTimer, revealRound, nextRound } = await import("../timers.js");
const { supportSkip } = await import("../admin.js");
const { applySettings } = await import("../rooms.js");

const CODE = "PANNE1";
const sent = [];
const io = {
  to: () => ({ emit: (ev, d) => sent.push([ev, d]) }),
  sockets: { adapter: { rooms: new Map() }, sockets: new Map() },
};
const titres = (n) =>
  Array.from({ length: n }, (_, i) => ({
    id: `t${i}`,
    title: `t${i}`,
    artist: "A",
    playlistId: "p1",
  }));

function salonDeTest() {
  const full = titres(12);
  salonRooms[CODE] = {
    code: CODE,
    pro: false,
    settings: { maxRounds: 5, roundDuration: 30, answerMode: "free" },
    players: {},
    game: {
      phase: "lobby",
      currentRound: 0,
      fullPlaylist: full,
      sessionPlaylist: full.slice(0, 5),
      played: [],
      history: [],
    },
  };
  return salonRooms[CODE].game;
}

describe("protections de la musique", () => {
  beforeEach(() => {
    for (const k of Object.keys(salonRooms)) delete salonRooms[k];
    sent.length = 0;
    recherches = 0;
    panne = false;
  });

  it("sans vidéo, la manche se joue avec l'extrait audio", async () => {
    const game = salonDeTest();
    for (const t of game.sessionPlaylist)
      t.preview_url = `https://cdn/${t.id}.mp3`;
    panne = true;
    await startNextRound(CODE, io);
    expect(game.phase).toBe("round");
    expect(game.currentVideo).toMatchObject({ audio: true });
    expect(game.videoOutage).toBeFalsy();
    const [, round] = sent.find(([ev]) => ev === "salon_round_start");
    expect(round.audioUrl.startsWith("https://cdn/")).toBe(true);
  });

  it("une vidéo trouvée n'est plus recherchée", async () => {
    const salon = { game: salonDeTest(), settings: { roundDuration: 30 } };
    const t = salon.game.fullPlaylist[0];
    await findVideo(salon, t);
    await findVideo(salon, t);
    expect(recherches).toBe(1);
  });

  it("le lobby vérifie toute la musique de la partie", async () => {
    salonDeTest();
    const salon = salonRooms[CODE];
    salon.game.sessionPlaylist[0].preview_url = "https://cdn/x.mp3";
    panne = true;
    await checkSession(salon, io);
    expect(salon.game.mediaCheck).toEqual({
      total: 5,
      video: 0,
      audio: 1,
      missing: 4,
      spares: 7,
      dead: expect.arrayContaining(["t1", "t2", "t3", "t4"]),
    });
  });
});

describe("panne de recherche vidéo", () => {
  beforeEach(() => {
    for (const k of Object.keys(salonRooms)) delete salonRooms[k];
    sent.length = 0;
    alertes.length = 0;
    panne = true;
    vi.useRealTimers();
  });
  afterEach(() => setIO(null));

  it("la partie attend au lieu de se terminer, sans perdre de titre", async () => {
    vi.useFakeTimers();
    const game = salonDeTest();
    startNextRound(CODE, io);
    await vi.waitFor(() => expect(game.videoOutage).toBe(true));

    expect(game.phase).not.toBe("gameover");
    expect(game.currentRound).toBe(0);
    expect(game.sessionPlaylist).toHaveLength(5);
    expect(alertes).toHaveLength(1);
    expect(
      sent.some(([ev, d]) => ev === "salon_video_outage" && d.retryIn),
    ).toBe(true);

    // Toujours en panne : on réessaie sans jamais finir la partie
    await vi.advanceTimersByTimeAsync(10_000);
    expect(game.phase).not.toBe("gameover");
    expect(game.sessionPlaylist).toHaveLength(5);

    // YouTube revient : la manche démarre au prochain essai
    panne = false;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(game.phase).toBe("round");
    expect(game.currentRound).toBe(1);
    expect(
      salonRooms[CODE]._journal
        .map((e) => e.text)
        .filter((x) => !x.startsWith("Titre injouable")),
    ).toEqual([
      "La musique joue de nouveau",
      "Musique en panne : la partie attend",
    ]);
  });

  it("« Manche suivante » pendant la panne remplace le nouvel essai", async () => {
    vi.useFakeTimers();
    const game = salonDeTest();
    Object.assign(game, { phase: "summary", currentRound: 1, history: [{}] });
    startNextRound(CODE, io);
    await vi.waitFor(() => expect(game.videoOutage).toBe(true));
    // Toujours en panne : la régie insiste, aucun titre n'est brûlé
    for (let i = 0; i < 5; i++) {
      nextRound(CODE, io);
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(game).toMatchObject({ phase: "summary", currentRound: 1 });
    expect(game.sessionPlaylist).toHaveLength(5);

    // YouTube revient : un appui lance la manche 1, le nouvel essai est annulé
    panne = false;
    sent.length = 0;
    nextRound(CODE, io);
    await vi.advanceTimersByTimeAsync(0);
    startTimer(CODE, io);
    expect(game).toMatchObject({ currentRound: 2, timerActive: true });
    expect(game.timers.map((t) => t.type)).not.toContain("outage");
  });

  it("un réglage changé pendant la panne relance sans brûler de titre", async () => {
    vi.useFakeTimers();
    const game = salonDeTest();
    Object.assign(game, { phase: "summary", currentRound: 1, history: [{}] });
    startNextRound(CODE, io);
    await vi.waitFor(() => expect(game.videoOutage).toBe(true));
    // Toujours en panne : la file et le numéro de manche ne bougent pas
    applySettings(CODE, { roundDuration: 20 }, io, () => true);
    await vi.advanceTimersByTimeAsync(0);
    expect(game).toMatchObject({ phase: "summary", currentRound: 1 });
    expect(game.sessionPlaylist).toHaveLength(5);

    // YouTube revient : la manche 2 se joue, sans nouvel essai par-dessus
    panne = false;
    applySettings(CODE, { roundDuration: 25 }, io, () => true);
    await vi.advanceTimersByTimeAsync(0);
    startTimer(CODE, io);
    expect(game).toMatchObject({ currentRound: 2, timerActive: true });
    expect(game.timers.map((t) => t.type)).not.toContain("outage");
  });

  // Trouvé par le test de modèle : la manche ratée gardait la phase « round »,
  // un « musique prête » tardif de la TV la lançait sans titre ni numéro
  it("en attente du nouvel essai, rien ne joue ni ne passe la manche ratée", async () => {
    vi.useFakeTimers();
    setIO(io);
    const game = salonDeTest();
    const salon = salonRooms[CODE];
    panne = false;
    await startNextRound(CODE, io);
    // La TV ne lit aucune des vidéos trouvées
    for (let i = 0; i < 4; i++) {
      skipTrack(CODE, io);
      await vi.advanceTimersByTimeAsync(0);
    }
    expect(game).toMatchObject({
      videoOutage: true,
      phase: "round",
      currentVideo: null,
    });
    const avant = JSON.stringify([game.sessionPlaylist, game.played]);
    sent.length = 0;

    // Pause posée avant la panne : la manche ratée attend toujours
    game.paused = true;
    expect(refusedIn("salon_reveal", salon)).toBe("outage");
    game.paused = false;
    startTimer(CODE, io); // filet de 12 s ou « musique prête » tardif
    revealRound(CODE, "Réponse révélée", io);
    expect(() => supportSkip(CODE)).toThrow("Musique en panne");
    skipTrack(CODE, io); // vidéo ratée signalée encore une fois
    salon.settings.answerMode = "multiple";
    salon.players.Ana = { username: "Ana", score: 0, _fullFoundCounted: true };
    checkEveryoneDone(CODE, io); // tout le monde avait déjà répondu
    expect(game).toMatchObject({ timerActive: false, currentRound: 0 });
    expect(game.history).toEqual([]);
    expect(JSON.stringify([game.sessionPlaylist, game.played])).toBe(avant);
    expect(sent).toEqual([]);

    // Le nouvel essai trouve la vidéo : la manche 1 se joue normalement
    await vi.advanceTimersByTimeAsync(10_000);
    expect(game.currentRound).toBe(1);
    expect(refusedIn("salon_music_ready", salon)).toBeNull();
    startTimer(CODE, io);
    expect(game.timerActive).toBe(true);
  });
});
