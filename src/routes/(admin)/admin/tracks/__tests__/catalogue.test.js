import { describe, it, expect, vi } from "vitest";

const m = vi.hoisted(() => ({ logs: [], lot: null, query: null }));
vi.mock("#lib/server/config.js", () => ({ getAdminClient: () => ({}) }));
vi.mock("#lib/server/middleware/auth.js", () => ({
  logAdminAction: async (...a) => m.logs.push(a),
}));
vi.mock("#lib/server/services/admin/catalogue.js", async (orig) => ({
  ...(await orig()),
  cataloguePage: async (q) => ((m.query = q), { tracks: [], count: 0 }),
  addTracksToPlaylist: async (p, ids) => m.lot(p, ids),
}));

const { load, actions } = await import("../+page.server.js");

const form = (entries) => {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return { formData: async () => fd };
};

describe("Admin › Catalogue › Titres", () => {
  it("lit les filtres de l'adresse, refusé sans session admin", async () => {
    const url = new URL("http://x/admin/tracks?f=nosound&sort=played");
    const r = await load({ url, locals: { adminId: "a" } });
    expect(m.query).toMatchObject({ filter: "nosound", sort: "played" });
    expect(r.pageSize).toBe(50);
    expect(() => load({ url, locals: {} })).toThrow();
  });

  it("ajout en lot : tous les titres passés, action journalisée", async () => {
    m.lot = (p, ids) => ({ added: ids.length, already: 0 });
    const r = await actions.addToPlaylist({
      request: form([
        ["playlist_id", "p1"],
        ["track_id", "t1"],
        ["track_id", "t2"],
      ]),
      locals: { adminId: "a" },
    });
    expect(r).toEqual({ success: true, lot: { added: 2, already: 0 } });
    expect(m.logs[0].slice(0, 4)).toEqual([
      "a",
      "add_tracks",
      "p1",
      "playlist",
    ]);
  });

  it("refus du service : message, rien journalisé", async () => {
    m.logs.length = 0;
    m.lot = () => ({ error: "Choisis une playlist." });
    const r = await actions.addToPlaylist({
      request: form([["track_id", "t1"]]),
      locals: { adminId: "a" },
    });
    expect(r).toEqual({ success: false, error: "Choisis une playlist." });
    expect(m.logs).toEqual([]);
  });
});
