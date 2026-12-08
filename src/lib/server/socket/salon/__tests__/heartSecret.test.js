import { describe, it, expect, beforeEach, vi } from "vitest";

// Le cœur avec le vrai salonLiveState : rien du titre en cours ni passé
vi.mock("../../../config.js", () => ({
  supabase: {},
  getAdminClient: () => ({ rpc: async () => ({ error: null }) }),
}));

const { salonRooms, setIO } = await import("../../../state.js");
const { CODE, makeIo, salonDeTest } = await import("./salonHarness.js");
const { note } = await import("../journal.js");
const { salonHeart } = await import("../heart.js");

const SECRETS = ["ARTISTE_SECRET", "TITRE_SECRET", "yt_SECRET", "PASSE_SECRET"];

beforeEach(() => {
  for (const k of Object.keys(salonRooms)) delete salonRooms[k];
  salonDeTest();
  setIO(makeIo().io);
});

describe("cœur d'un salon : jamais de titre", () => {
  it("ni le titre en cours, ni l'historique, ni un titre injouable nommé dans une note", () => {
    const salon = salonRooms[CODE];
    const track = {
      id: 7,
      artist: "ARTISTE_SECRET",
      title: "TITRE_SECRET",
      youtube_id: "yt_SECRET",
    };
    Object.assign(salon.game, {
      phase: "round",
      currentRound: 2,
      currentTrack: track,
      currentVideo: { videoId: "yt_SECRET" },
      fullPlaylist: [track],
      history: [{ answer: "PASSE_SECRET" }],
      timerActive: true,
      endsAt: Date.now() + 20_000,
    });
    note(salon, "Titre injouable passé : ARTISTE_SECRET - TITRE_SECRET");
    const h = salonHeart(CODE);
    expect(h.feed[0].text).toBe("Titre injouable passé");
    const out = JSON.stringify(h);
    for (const s of SECRETS) expect(out).not.toContain(s);
  });

  it("QCM : pendant la manche, ceux qui ont répondu ; à la réponse, ceux qui ont juste", () => {
    const salon = salonRooms[CODE];
    salon.settings.answerMode = "multiple";
    salon.players = {
      Lou: { username: "Lou", _fullFoundCounted: true, _choiceIndex: 1 },
      Sam: { username: "Sam", _fullFoundCounted: true, _choiceIndex: 2 },
      Ina: { username: "Ina" },
    };
    Object.assign(salon.game, { phase: "round", correctChoiceIndex: 1 });
    expect(salonHeart(CODE)).toMatchObject({ found: 2, qcm: true });
    salon.game.phase = "summary";
    expect(salonHeart(CODE)).toMatchObject({ found: 1, qcm: true });
  });

  it("décompte de départ : le cœur dit « Lancement »", () => {
    salonRooms[CODE].game._starting = true;
    expect(salonHeart(CODE).step).toBe("starting");
  });
});
