import { describe, it, expect, beforeEach, vi } from "vitest";

// « Les joueurs peuvent reprendre mes playlists » : coupé par défaut, réglable
// à tout moment, sans ZIK Pro (boucle joueur → organisateur, lot 4b)
vi.mock("../../../config.js", () => ({ supabase: {} }));
vi.mock("../../../middleware/auth.js", () => ({ userClient: () => ({}) }));
vi.mock("../../../services/pro.js", () => ({ isPro: async () => false }));
vi.mock("../snapshot.js", () => ({ saveSnapshot: async () => {} }));
vi.mock("../players.js", () => ({
  broadcastRoster: () => {},
  teamLimit: () => 2,
  staff: () => ({ emit: () => {} }),
}));
vi.mock("../timers.js", () => ({
  armNext: () => {},
  scheduleCleanup: () => {},
}));
vi.mock("../media.js", () => ({
  checkSession: async () => {},
  findVideo: async () => ({ video: { id: "v" }, safeStart: 0 }),
  previewUrl: async () => null,
}));
vi.mock("../tracks.js", () => ({
  loadSalonTracks: async () =>
    Array.from({ length: 5 }, (_, i) => ({ id: `t${i}`, title: `t${i}` })),
  buildSessionPlaylist: (tracks, n) => tracks.slice(0, n),
}));

const { salonRooms, setIO } = await import("../../../state.js");
const { createSalonRoom, applySettings } = await import("../rooms.js");

const envois = [];
const io = { to: () => ({ emit: (ev, data) => envois.push({ ev, data }) }) };
setIO(io);
const base = { maxRounds: 5, roundDuration: 30, teamCount: 0 };

describe("partage des playlists avec les joueurs", () => {
  beforeEach(() => {
    for (const k of Object.keys(salonRooms)) delete salonRooms[k];
    envois.length = 0;
  });

  it("coupé par défaut, activé seulement par un vrai oui", async () => {
    const a = await createSalonRoom({ playlistIds: ["p1"], settings: base });
    expect(salonRooms[a.code].settings.sharePlaylists).toBe(false);
    for (const v of ["oui", 1, {}]) {
      const r = await createSalonRoom({
        playlistIds: ["p1"],
        settings: { ...base, sharePlaylists: v },
      });
      expect(salonRooms[r.code].settings.sharePlaylists).toBe(false);
    }
    const b = await createSalonRoom({
      playlistIds: ["p1"],
      settings: { ...base, sharePlaylists: true },
    });
    expect(salonRooms[b.code].settings.sharePlaylists).toBe(true);
  });

  it("la régie le change en pleine partie, sans ZIK Pro", async () => {
    const { code } = await createSalonRoom({
      playlistIds: ["p1"],
      settings: base,
    });
    salonRooms[code].game.phase = "round";
    applySettings(code, { sharePlaylists: true }, io, () => false);
    expect(salonRooms[code].settings.sharePlaylists).toBe(true);
    expect(envois.at(-1).data.settings.sharePlaylists).toBe(true);
    applySettings(code, { sharePlaylists: "oui" }, io, () => false);
    expect(salonRooms[code].settings.sharePlaylists).toBe(false);
  });
});
