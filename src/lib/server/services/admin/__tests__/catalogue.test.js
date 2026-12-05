import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  rpc: [],
  page: { data: [], error: null },
  counts: { data: null, error: null },
  present: { data: [], error: null },
  last: { data: null, error: null },
  upsert: null,
  upsertError: null,
  forgot: [],
}));
vi.mock("../../../config.js", () => ({
  getAdminClient: () => ({
    schema: () => ({
      rpc: (name, args) => {
        m.rpc.push([name, args]);
        if (name === "admin_track_counts")
          return { maybeSingle: async () => m.counts };
        return Promise.resolve(m.page);
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            in: async () => m.present,
            order: () => ({
              limit: () => ({ maybeSingle: async () => m.last }),
            }),
          }),
        }),
        upsert: async (rows, opts) => {
          m.upsert = [rows, opts];
          return { error: m.upsertError };
        },
      }),
    }),
  }),
}));
vi.mock("../contenu.js", () => ({
  forgetPlaylists: async (ids) => m.forgot.push(...ids),
}));

const { catalogueQuery, cataloguePage, addTracksToPlaylist } =
  await import("../catalogue.js");
const { soundOf } = await import("../../../../shared/admin/trackSound.js");

const P = "11111111-1111-4111-8111-111111111111";
const T = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

beforeEach(() => {
  m.rpc.length = 0;
  m.forgot.length = 0;
  m.page = { data: [], error: null };
  m.counts = { data: null, error: null };
  m.present = { data: [], error: null };
  m.last = { data: null, error: null };
  m.upsert = null;
  m.upsertError = null;
});

describe("adresse du catalogue", () => {
  it("valeurs connues seulement, page bornée", () => {
    const q = (s) => catalogueQuery(new URLSearchParams(s));
    expect(q("")).toEqual({ q: "", filter: "all", sort: "recent", page: 1 });
    expect(q("f=repair&sort=played&page=3&q=%20jul%20")).toEqual({
      q: "jul",
      filter: "repair",
      sort: "played",
      page: 3,
    });
    expect(q("f=drop%20table&sort=x&page=-4")).toMatchObject({
      filter: "all",
      sort: "recent",
      page: 1,
    });
    expect(q("page=abc").page).toBe(1);
    expect(q("page=99999").page).toBe(1000);
    expect(q(`q=${"x".repeat(500)}`).q).toHaveLength(80);
  });
});

describe("santé d'un titre", () => {
  it("signalé d'abord, puis extrait, vidéo épinglée ou mémorisée, rien", () => {
    expect(soundOf({ open_issues: 2, preview_url: "u" })).toBe("reported");
    expect(soundOf({ deezer_id: "1" })).toBe("ok");
    expect(soundOf({ preview_url: "u" })).toBe("ok");
    expect(soundOf({ youtube_id: "y" })).toBe("video");
    expect(soundOf({ video_cache_id: "v" })).toBe("video");
    expect(soundOf({})).toBe("none");
  });
});

describe("page du catalogue", () => {
  it("joker de recherche échappé, page traduite en décalage, taux trouvé", async () => {
    m.page = {
      data: [
        { id: "a", players_exposed: 8, found_full: 6, total: 120 },
        { id: "c", players_exposed: 100, found_full: 39, total: 120 },
        {
          id: "b",
          players_exposed: 0,
          found_full: 0,
          deezer_id: "1",
          total: 120,
        },
      ],
      error: null,
    };
    m.counts = { data: { total: "120", repair: "4" }, error: null };
    const r = await cataloguePage({
      q: "100%_",
      filter: "repair",
      sort: "played",
      page: 2,
    });
    expect(m.rpc[0]).toEqual([
      "admin_track_page",
      {
        p_filter: "repair",
        p_q: "100\\%\\_",
        p_sort: "played",
        p_limit: 50,
        p_offset: 50,
      },
    ]);
    expect(r.count).toBe(120);
    expect(r.counts).toEqual({ total: 120, repair: 4 });
    expect(r.tracks[0]).toMatchObject({ found: 75, sound: "none" });
    expect(r.tracks[0].total).toBeUndefined();
    expect(r.tracks[0].low).toBe(false);
    expect(r.tracks[1]).toMatchObject({ found: 39, low: true });
    expect(r.tracks[2]).toMatchObject({ found: null, sound: "ok" });
  });

  it("base en erreur : message, liste vide", async () => {
    m.page = { data: null, error: { message: "panne" } };
    const r = await cataloguePage(catalogueQuery(new URLSearchParams()));
    expect(r).toMatchObject({ tracks: [], count: 0, error: "panne" });
  });
});

describe("ajout en lot à une playlist", () => {
  it("à la suite de la dernière position, sans doublon, cache des rooms vidé", async () => {
    m.present = { data: [{ track_id: T(2) }], error: null };
    m.last = { data: { position: 4 }, error: null };
    const r = await addTracksToPlaylist(P, [T(2), T(3), T(3), T(4)]);
    expect(r).toEqual({ added: 2, already: 1, ids: [T(3), T(4)] });
    expect(m.upsert).toEqual([
      [
        { playlist_id: P, track_id: T(3), position: 5 },
        { playlist_id: P, track_id: T(4), position: 6 },
      ],
      { onConflict: "playlist_id,track_id", ignoreDuplicates: true },
    ]);
    expect(m.forgot).toEqual([P]);
  });

  it("playlist vide : position 0 ; tout déjà dedans : rien écrit", async () => {
    await addTracksToPlaylist(P, [T(1)]);
    expect(m.upsert[0][0].position).toBe(0);
    m.upsert = null;
    m.present = { data: [{ track_id: T(1) }], error: null };
    expect(await addTracksToPlaylist(P, [T(1)])).toMatchObject({
      added: 0,
      already: 1,
    });
    expect(m.upsert).toBeNull();
  });

  it("entrées hostiles ou trop nombreuses : refusées sans écrire", async () => {
    expect((await addTracksToPlaylist("x", [T(1)])).error).toMatch(/playlist/);
    expect((await addTracksToPlaylist(P, ["1 or 1=1", null])).error).toMatch(
      /titre/,
    );
    const many = Array.from({ length: 101 }, (_, i) => T(i));
    expect((await addTracksToPlaylist(P, many)).error).toMatch(/100/);
    expect(m.upsert).toBeNull();
  });

  it("base en erreur : message en français", async () => {
    m.upsertError = { message: "duplicate key" };
    expect(await addTracksToPlaylist(P, [T(9)])).toEqual({
      error: "Ajout impossible. Réessaie.",
    });
    m.present = { data: null, error: { message: "x" } };
    expect((await addTracksToPlaylist(P, [T(9)])).error).toMatch(/Lecture/);
  });
});

describe("filtres écrits trois fois, toujours d'accord", async () => {
  const { readFileSync } = await import("node:fs");
  const { FILTERS } = await import("../catalogue.js");
  const { CATALOGUE_FILTERS, EMPTY } =
    await import("../../../../components/admin/catalogue/filters.js");
  const sql = readFileSync(
    "supabase/migrations/20261205190000_catalogue_admin.sql",
    "utf8",
  );

  it("service, pilules, messages vides et fonction SQL", () => {
    expect(CATALOGUE_FILTERS.map(([k]) => k)).toEqual(FILTERS);
    expect(Object.keys(EMPTY)).toEqual(FILTERS);
    for (const f of FILTERS.slice(1)) expect(sql).toContain(`when '${f}'`);
  });
});
