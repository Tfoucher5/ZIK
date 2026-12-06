import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { disarm } from "../alarms.js";

vi.mock("../../game/audio.js", () => ({ validPreviewUrl: () => null }));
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
vi.mock("../persist.js", () => ({ recordSalonGameEnd: () => {} }));
vi.mock("../../../services/music/trackIssues.js", async (importOriginal) => ({
  ...(await importOriginal()),
  reportTrackIssue: () => {},
  getVideoSettings: async () => ({ minStart: 20, exclude: [] }),
}));

const { salonRooms } = await import("../../../state.js");
const { clock } = await import("../clock.js");
const { startNextRound } = await import("../rounds.js");
const { knownVideo } = await import("../tracks.js");

const CODE = "HASARD";
const io = {
  to: () => ({ emit: () => {} }),
  sockets: { adapter: { rooms: new Map() }, sockets: new Map() },
};
const reel = { ...clock };
let maths;

// Même suite d'aléas à chaque appel de rejoue()
const graine = [0.3, 0.8, 0.1, 0.6, 0.45, 0.9, 0.2, 0.7];
function rejoue() {
  let i = 0;
  clock.random = () => graine[i++ % graine.length];
}

const piste = (artist, title) => ({
  id: `${artist}-${title}`,
  artist,
  title,
  youtube_id: `v-${title}`,
  playlistId: "p1",
});
const titres = [
  piste("A", "Un"),
  piste("A", "Deux"),
  piste("B", "Trois"),
  piste("C", "Quatre"),
  piste("D", "Cinq"),
  piste("E", "Six"),
];

async function mancheQcm() {
  rejoue();
  salonRooms[CODE] = {
    code: CODE,
    settings: { maxRounds: 5, roundDuration: 30, answerMode: "multiple" },
    players: {},
    game: {
      phase: "lobby",
      currentRound: 0,
      fullPlaylist: titres,
      sessionPlaylist: [titres[0]],
      played: [],
      history: [],
    },
  };
  await startNextRound(CODE, io);
  const g = salonRooms[CODE].game;
  clearInterval(g.interval);
  disarm(g, "musicReady");
  return g.choices;
}

beforeEach(() => {
  maths = vi.spyOn(Math, "random");
});
afterEach(() => {
  Object.assign(clock, reel);
  maths.mockRestore();
  delete salonRooms[CODE];
});

describe("la soirée tire tout son hasard dans clock.js", () => {
  it("le QCM d'une manche se rejoue à l'identique", async () => {
    const premier = await mancheQcm();
    expect(premier).toHaveLength(4);
    expect(premier).toContain("A - Un");
    expect(await mancheQcm()).toEqual(premier);
    expect(maths).not.toHaveBeenCalled();
  });

  it("le départ d'un clip trouvé la nuit suit le hasard de la soirée", async () => {
    clock.random = () => 0.5;
    const r = await knownVideo({ cachedVideo: { id: "x", duration: 200 } }, 30);
    // 20 + floor(0,5 × (160 − 20))
    expect(r.safeStart).toBe(90);
    expect(maths).not.toHaveBeenCalled();
  });
});
