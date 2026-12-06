import { describe, it, expect, beforeEach, vi } from "vitest";

const live = vi.fn();
vi.mock("../admin.js", () => ({ salonLiveState: (c) => live(c) }));

const { salonRooms, salonJournal, healthProbes } =
  await import("../../../state.js");
const { salonHeart, heartList, codeOf } = await import("../heart.js");

const NOW = 1_800_000_000_000;

function salon(code, game = {}, extra = {}) {
  return {
    code,
    players: {
      Lou: { username: "Lou", _fullFoundCounted: true },
      Noé: { username: "Noé", _disconnected: true, _offlineAt: NOW - 6000 },
      Jade: {
        username: "Jade",
        _disconnected: true,
        _offlineAt: NOW - 130_000,
      },
    },
    journalSeq: 214,
    _journalTail: [
      {
        seq: 214,
        at: new Date(NOW).toISOString(),
        type: "manche",
        text: null,
        data: { manche: 6 },
      },
    ],
    game: { phase: "round", timerActive: true, endsAt: NOW + 25_000, ...game },
    ...extra,
  };
}

function liveOf(code, over = {}) {
  return {
    code,
    pro: true,
    phase: salonRooms[code].game.phase,
    paused: false,
    outage: false,
    round: 6,
    rounds: 10,
    screens: 1,
    controls: 1,
    phones: 1,
    players: 3,
    hostConnected: true,
    support: null,
    ...over,
  };
}

beforeEach(() => {
  for (const k of Object.keys(salonRooms)) delete salonRooms[k];
  for (const k of Object.keys(healthProbes)) delete healthProbes[k];
  live.mockReset();
  live.mockImplementation((c) => (salonRooms[c] ? liveOf(c) : null));
});

describe("cœur d'un salon", () => {
  it("dit où il en est, qui a décroché depuis quand, sans titre ni réponse", () => {
    salonRooms.K7P2QX = salon("K7P2QX");
    const h = salonHeart("K7P2QX", NOW);
    expect(h.step).toBe("round");
    expect(h.found).toBe(1);
    expect(h.offline).toEqual([
      { pseudo: "Jade", since: NOW - 130_000 },
      { pseudo: "Noé", since: NOW - 6000 },
    ]);
    expect(h.seq).toBe(214);
    expect(h.feed[0]).toMatchObject({ seq: 214, t: NOW, type: "manche" });
    expect(h.timers).toEqual([{ label: "Fin de manche", at: NOW + 25_000 }]);
    expect(JSON.stringify(h)).not.toMatch(/currentTrack|youtube|title|answer/);
  });

  it("manche sans chrono ni pause : la TV cherche encore la musique", () => {
    salonRooms.AB12 = salon("AB12", {
      timerActive: false,
      timers: [{ type: "musicReady", dueAt: NOW + 12_000 }],
    });
    const h = salonHeart("AB12", NOW);
    expect(h.step).toBe("media");
    expect(h.timers).toEqual([{ label: "Filet du chrono", at: NOW + 12_000 }]);
  });

  it("frise lue sur la table des phases : revanche, recherche, panne", () => {
    const etape = (game) => {
      salonRooms.AB12 = salon("AB12", game);
      return salonHeart("AB12", NOW).step;
    };
    expect(etape({ phase: "gameover", _starting: true })).toBe("starting");
    expect(etape({ phase: "summary", gen: 2, _resolving: { gen: 2 } })).toBe(
      "media",
    );
    expect(etape({ phase: "summary", videoOutage: true })).toBe("media");
    expect(etape({ phase: "summary", paused: true })).toBe("summary");
    expect(etape({ phase: "round", paused: true, timerActive: false })).toBe(
      "round",
    );
  });

  it("décompte et minuteurs de départ : échéance si connue, sinon le nom", () => {
    salonRooms.AB12 = salon(
      "AB12",
      {
        phase: "summary",
        timers: [
          { type: "break", dueAt: NOW + 5000 },
          { type: "outage", dueAt: NOW + 9000 },
        ],
        _break: { kind: "next", endsAt: NOW + 5000 },
      },
      { _hostDcTimer: 1, _cleanupTimer: 1 },
    );
    expect(salonHeart("AB12", NOW).timers).toEqual([
      { label: "Manche suivante", at: NOW + 5000 },
      { label: "Nouvel essai (panne de musique)", at: NOW + 9000 },
      { label: "Départ de l'hôte", at: null },
    ]);
  });

  it("santé : dernier lot du journal et sondes au vert", () => {
    salonRooms.AB12 = salon("AB12");
    salonJournal.lastFlushAt = NOW - 600;
    healthProbes.db = { level: "ok" };
    healthProbes.site = { level: "warn" };
    expect(salonHeart("AB12", NOW).health).toMatchObject({
      lastFlushAt: NOW - 600,
      probesOk: 1,
      probes: 2,
    });
  });

  it("salon fermé ou code absent : rien", () => {
    expect(salonHeart("ZZZZ")).toBeNull();
    expect(salonHeart(null)).toBeNull();
  });

  it("la liste met en tête le salon qui appelle, le plus ancien d'abord", () => {
    for (const c of ["CALME1", "APPEL2", "APPEL1"]) salonRooms[c] = salon(c);
    live.mockImplementation((c) =>
      liveOf(c, {
        support: c.startsWith("APPEL")
          ? {
              open: true,
              requestedAt: c === "APPEL1" ? 1 : 2,
              adminJoined: false,
            }
          : null,
        hostConnected: c !== "CALME1",
      }),
    );
    const list = heartList();
    expect(list.map((s) => s.code)).toEqual(["APPEL1", "APPEL2", "CALME1"]);
    expect(list[2]).toMatchObject({ calling: false, hostGone: true });
  });

  it("un code d'URL hostile ne passe pas", () => {
    expect(codeOf("k7p2qx")).toBe("K7P2QX");
    expect(codeOf("../x")).toBeNull();
    expect(codeOf("A".repeat(20))).toBeNull();
    expect(codeOf(null)).toBeNull();
  });
});
