import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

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

const { salonRooms } = await import("../../../state.js");
const { startNextRound } = await import("../rounds.js");
const { registerSalon } = await import("../index.js");
const { arm, armed } = await import("../alarms.js");
const { CODE, CLE, makeIo, makeSocket, salonDeTest } =
  await import("./salonHarness.js");

const flush = () => new Promise((r) => setImmediate(r));
const titres = ["a", "b", "c"].map((id) => ({
  id,
  title: id,
  youtube_id: `v${id}`,
}));

let h, regie, libere;
const manches = () =>
  h.emissions.filter(
    (e) =>
      e.event === "salon_round_start" &&
      e.cibles.includes(`salon:screens:${CODE}`),
  );

beforeEach(() => {
  salonDeTest();
  const game = salonRooms[CODE].game;
  Object.assign(game, {
    phase: "summary",
    currentRound: 1,
    history: [{ answer: "x" }],
    fullPlaylist: titres,
    sessionPlaylist: [...titres],
  });
  salonRooms[CODE].settings.showAnswerDuration = 5;
  h = makeIo();
  registerSalon(h.io);
  regie = makeSocket("regie", h.rooms);
  h.connecte(regie);
  regie.handlers.salon_join_host({ code: CODE, key: CLE });
  m.settings.mockReset().mockResolvedValue({ exclude: [], minStart: 15 });
  m.settings.mockReturnValueOnce(new Promise((r) => (libere = r)));
});
afterEach(() => {
  const g = salonRooms[CODE]?.game;
  clearInterval(g?.interval);
  clearTimeout(g?._alarms?.musicReady);
  clearTimeout(g?._alarms?.break);
  clearTimeout(g?._alarms?.outage);
  clearTimeout(salonRooms[CODE]?._cleanupTimer);
  vi.useRealTimers();
  delete salonRooms[CODE];
});

describe("pause pendant la recherche du média", () => {
  it("la TV ne reçoit pas la manche tant que la pause dure", async () => {
    const game = salonRooms[CODE].game;
    const enCours = startNextRound(CODE, h.io);
    await regie.handlers.salon_pause();
    libere({ exclude: [], minStart: 15 });
    await enCours;
    await flush();

    expect(manches()).toHaveLength(0);
    expect(game.phase).toBe("summary");
    expect(game.paused).toBe(true);
    expect(armed(game, "musicReady")).toBe(false);
    // Le titre n'est pas consommé : il repart à la reprise
    expect(game.currentRound).toBe(1);
    expect(game.played).toEqual([]);
    expect(game.sessionPlaylist.at(-1).id).toBe("c");
  });

  it("la reprise relance la même manche, avec un seul minuteur", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const game = salonRooms[CODE].game;
    const enCours = startNextRound(CODE, h.io);
    await regie.handlers.salon_pause();
    libere({ exclude: [], minStart: 15 });
    await enCours;
    await regie.handlers.salon_resume();
    const set = vi.spyOn(globalThis, "setTimeout");
    await vi.advanceTimersByTimeAsync(3000);
    await flush();

    expect(manches()).toHaveLength(1);
    expect(game.phase).toBe("round");
    expect(game.currentRound).toBe(2);
    expect(game.currentTrack.id).toBe("c");
    expect(set.mock.calls.filter(([, ms]) => ms === 12000)).toHaveLength(1);
  });

  it("en mode manuel, la reprise relance aussi la manche attendue", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    salonRooms[CODE].settings.manualNext = true;
    const enCours = startNextRound(CODE, h.io);
    await regie.handlers.salon_pause();
    libere({ exclude: [], minStart: 15 });
    await enCours;
    expect(manches()).toHaveLength(0);
    await regie.handlers.salon_resume();
    await vi.advanceTimersByTimeAsync(3000);
    await flush();
    expect(manches()).toHaveLength(1);
  });

  it("une panne vidéo en attente ne relance pas la manche pendant la pause, la reprise si", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const game = salonRooms[CODE].game;
    salonRooms[CODE].settings.manualNext = true;
    libere({ exclude: [], minStart: 15 });
    game.videoOutage = true;
    arm(game, "outage", 10_000, () => startNextRound(CODE, h.io));
    await regie.handlers.salon_pause();
    await vi.advanceTimersByTimeAsync(20_000);
    await flush();
    expect(manches()).toHaveLength(0);
    expect(game.currentRound).toBe(1);

    await regie.handlers.salon_resume();
    await vi.advanceTimersByTimeAsync(3000);
    await flush();
    expect(manches()).toHaveLength(1);
    expect(game).toMatchObject({ phase: "round", currentRound: 2 });
  });
});
