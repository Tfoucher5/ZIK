import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  calls: [],
  result: { data: null, error: null },
}));
vi.mock("../../../config.js", () => ({
  supabase: {},
  getAdminClient: () => {
    const q = new Proxy(
      {},
      {
        get: (_, k) =>
          k === "maybeSingle"
            ? async () => m.result
            : (...a) => (m.calls.push([k, ...a]), q),
      },
    );
    return q;
  },
}));
vi.mock("#lib/server/middleware/auth.js", () => ({ checkRateLimit() {} }));

const { salonRooms } = await import("../../../state.js");
const { sharedPlaylists } = await import("../sharedPlaylists.js");
const { GET } =
  await import("../../../../../routes/(site)/api/salon/depuis/+server.js");

beforeEach(() => {
  m.calls.length = 0;
  m.result = { data: null, error: null };
  for (const k of Object.keys(salonRooms)) delete salonRooms[k];
});

describe("arrivée après une partie : playlists partagées par l'hôte", () => {
  it("code invalide : rien, sans lire la base", async () => {
    for (const c of [null, "", "abc", "K7P2QX'--", "ABCDEFG"])
      expect(await sharedPlaylists(c)).toEqual([]);
    expect(m.calls).toEqual([]);
  });

  it("soirée encore ouverte : ses playlists si l'hôte partage, sinon rien", async () => {
    salonRooms.K7P2QX = {
      settings: { sharePlaylists: true, playlistIds: ["p1"] },
    };
    expect(await sharedPlaylists("K7P2QX")).toEqual(["p1"]);
    salonRooms.K7P2QX.settings.sharePlaylists = false;
    expect(await sharedPlaylists("K7P2QX")).toEqual([]);
    expect(m.calls).toEqual([]);
  });

  it("soirée fermée : la dernière partie de ce code dans les 24 h", async () => {
    m.result = { data: { shared_playlist_ids: ["p2"] }, error: null };
    const now = Date.parse("2026-12-05T20:00:00Z");
    expect(await sharedPlaylists("K7P2QX", now)).toEqual(["p2"]);
    expect(m.calls).toEqual(
      expect.arrayContaining([
        ["schema", "play"],
        ["from", "games"],
        ["eq", "room_id", "K7P2QX"],
        ["eq", "source", "salon"],
        ["gte", "started_at", "2026-12-04T20:00:00.000Z"],
      ]),
    );
  });

  it("partie sans partage, introuvable ou base en erreur : rien", async () => {
    m.result = { data: { shared_playlist_ids: null }, error: null };
    expect(await sharedPlaylists("K7P2QX")).toEqual([]);
    m.result = { data: null, error: null };
    expect(await sharedPlaylists("K7P2QX")).toEqual([]);
    m.result = { data: null, error: { message: "panne" } };
    expect(await sharedPlaylists("K7P2QX")).toEqual([]);
  });

  it("route : code mis en capitales, réponse en liste", async () => {
    salonRooms.K7P2QX = {
      settings: { sharePlaylists: true, playlistIds: ["p1"] },
    };
    const res = await GET({
      url: new URL("http://x/api/salon/depuis?code=k7p2qx"),
      request: new Request("http://x"),
    });
    expect(await res.json()).toEqual({ playlistIds: ["p1"] });
  });
});
