import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ reads: 0, fail: false, rows: {}, cols: {} }));
vi.mock("../../../config.js", () => ({
  getAdminClient: () => ({
    schema: () => ({
      from: (table) => ({
        select: (cols) => (
          (m.cols[table] = cols),
          {
            order: () => ({
              range: async () => {
                m.reads++;
                if (m.fail) return { data: null, error: new Error("panne") };
                return { data: m.rows[table] ?? [], error: null };
              },
            }),
          }
        ),
      }),
    }),
  }),
}));

const { salonRooms } = await import("../../../state.js");
const { adminSearch, resetSearch } = await import("../search.js");
const { GET } =
  await import("../../../../../routes/(site)/api/admin/search/+server.js");

beforeEach(() => {
  resetSearch();
  m.reads = 0;
  m.fail = false;
  m.rows = {
    tracks: [
      { id: 1, artist: "JuL", title: "Tchikita" },
      { id: 2, artist: "PNL", title: "Au DD" },
    ],
    custom_playlists: [{ id: "p1", name: "Rap marseillais", track_count: 120 }],
    profiles: [{ id: "u1", username: "jul.tchk" }],
  };
  for (const k of Object.keys(salonRooms)) delete salonRooms[k];
});

describe("Ctrl+K de l'admin", () => {
  it("titres, playlists et joueurs, tolérant aux fautes", async () => {
    const r = await adminSearch("tchikitta jull");
    expect(r.tracks[0]).toMatchObject({ id: 1, title: "Tchikita" });
    expect((await adminSearch("rap marseilais")).playlists[0].id).toBe("p1");
    expect((await adminSearch("jul.tchk")).players[0].id).toBe("u1");
  });

  it("colonnes qui existent en base (l'année vit dans cards.cards)", async () => {
    await adminSearch("jul");
    expect(m.cols).toEqual({
      tracks: "id, artist, title",
      custom_playlists: "id, name, track_count, is_official",
      profiles: "id, username",
    });
  });

  it("listes lues une fois puis gardées 5 minutes", async () => {
    await adminSearch("jul", 0);
    const n = m.reads;
    await adminSearch("pnl", 60_000);
    expect(m.reads).toBe(n);
    await adminSearch("pnl", 6 * 60_000);
    expect(m.reads).toBe(2 * n);
  });

  it("code d'une soirée en cours : la soirée, en capitales", async () => {
    salonRooms.K7P2QX = { game: { phase: "round" } };
    expect((await adminSearch("k7p2qx")).salon).toEqual({
      code: "K7P2QX",
      phase: "round",
    });
    expect((await adminSearch("ZZZZZZ")).salon).toBeNull();
  });

  it("vide ou hostile : rien, sans lire la base ; panne : relue au coup suivant", async () => {
    for (const q of [null, "", "   ", { a: 1 }])
      expect(await adminSearch(q)).toMatchObject({ tracks: [], salon: null });
    expect(await adminSearch("x".repeat(5000))).toMatchObject({ tracks: [] });
    resetSearch();
    m.fail = true;
    await expect(adminSearch("jul")).rejects.toThrow();
    m.fail = false;
    expect((await adminSearch("jul")).tracks).not.toEqual([]);
  });

  it("route : refusée sans session admin", async () => {
    const url = new URL("http://x/api/admin/search?q=jul");
    await expect(GET({ url, locals: {} })).rejects.toMatchObject({
      status: 403,
    });
    const res = await GET({ url, locals: { adminId: "a" } });
    expect((await res.json()).tracks[0].title).toBe("Tchikita");
  });
});
