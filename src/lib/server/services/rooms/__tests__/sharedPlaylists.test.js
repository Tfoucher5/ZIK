import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  calls: [],
  single: { data: null, error: null },
  publics: { data: [], error: null },
  fail: false,
}));
vi.mock("../../../config.js", () => ({
  supabase: {},
  getAdminClient: () => {
    let table;
    const q = new Proxy(
      {},
      {
        get: (_, k) => {
          if (k === "maybeSingle") return async () => m.single;
          if (k === "then")
            return (ok, ko) => {
              const r =
                table === "custom_playlists"
                  ? m.publics
                  : { error: m.fail ? { message: "panne" } : null };
              return Promise.resolve(r).then(ok, ko);
            };
          return (...a) => {
            if (k === "from") table = a[0];
            m.calls.push([k, ...a]);
            return q;
          };
        },
      },
    );
    return q;
  },
}));
const rl = vi.hoisted(() => []);
vi.mock("#lib/server/middleware/auth.js", () => ({
  checkRateLimit: (...a) => rl.push(a),
}));

const { salonRooms } = await import("../../../state.js");
const { sharedPlaylists, syncShared } = await import("../sharedPlaylists.js");
const { GET } =
  await import("../../../../../routes/(site)/api/salon/depuis/+server.js");

const NOW = Date.parse("2026-12-05T20:00:00Z");
const salon = (over = {}) => ({
  code: "K7P2QX",
  pro: false,
  settings: { sharePlaylists: true, playlistIds: ["p1", "p2"] },
  ...over,
});

beforeEach(() => {
  m.calls.length = 0;
  rl.length = 0;
  m.single = { data: null, error: null };
  m.publics = { data: [{ id: "p1" }, { id: "p2" }], error: null };
  m.fail = false;
  for (const k of Object.keys(salonRooms)) delete salonRooms[k];
});

describe("arrivée après une partie : playlists partagées par l'hôte", () => {
  it("code invalide : rien, sans lire la base", async () => {
    for (const c of [null, "", "abc", "K7P2QX'--", "ABCDEFG"])
      expect(await sharedPlaylists(c)).toEqual([]);
    expect(m.calls).toEqual([]);
  });

  it("soirée ouverte : ses playlists publiques si l'hôte partage", async () => {
    salonRooms.K7P2QX = salon();
    m.publics = { data: [{ id: "p2" }], error: null };
    expect(await sharedPlaylists("K7P2QX")).toEqual(["p2"]);
    expect(m.calls).toEqual(
      expect.arrayContaining([
        ["schema", "catalog"],
        ["in", "id", ["p1", "p2"]],
        ["or", "is_public.eq.true,is_official.eq.true"],
      ]),
    );
  });

  it("soirée ouverte sans partage ou Pro : rien, sans lire la base", async () => {
    salonRooms.K7P2QX = salon({
      settings: { sharePlaylists: false, playlistIds: ["p1"] },
    });
    expect(await sharedPlaylists("K7P2QX")).toEqual([]);
    salonRooms.K7P2QX = salon({ pro: true });
    expect(await sharedPlaylists("K7P2QX")).toEqual([]);
    expect(m.calls).toEqual([]);
  });

  it("soirée fermée : le dernier choix de l'hôte dans les 24 h", async () => {
    m.single = { data: { playlist_ids: ["p2"] }, error: null };
    expect(await sharedPlaylists("K7P2QX", NOW)).toEqual(["p2"]);
    expect(m.calls).toEqual(
      expect.arrayContaining([
        ["schema", "salon"],
        ["from", "shared_playlists"],
        ["eq", "salon_code", "K7P2QX"],
        ["gte", "updated_at", "2026-12-04T20:00:00.000Z"],
      ]),
    );
  });

  it("introuvable, base en erreur ou playlists privées : rien", async () => {
    expect(await sharedPlaylists("K7P2QX")).toEqual([]);
    m.single = { data: null, error: { message: "panne" } };
    expect(await sharedPlaylists("K7P2QX")).toEqual([]);
    m.single = { data: { playlist_ids: ["p1"] }, error: null };
    m.publics = { data: [], error: null };
    expect(await sharedPlaylists("K7P2QX")).toEqual([]);
    m.publics = { data: null, error: { message: "panne" } };
    expect(await sharedPlaylists("K7P2QX")).toEqual([]);
  });
});

describe("tenue de la ligne partagée", () => {
  it("hôte qui partage : ligne écrite, anciennes lignes purgées", async () => {
    await syncShared(salon(), NOW);
    expect(m.calls).toEqual(
      expect.arrayContaining([
        [
          "upsert",
          {
            salon_code: "K7P2QX",
            playlist_ids: ["p1", "p2"],
            updated_at: "2026-12-05T20:00:00.000Z",
          },
        ],
        ["lt", "updated_at", "2026-12-04T20:00:00.000Z"],
      ]),
    );
  });

  it("partage coupé ou soirée Pro : ligne retirée", async () => {
    for (const s of [
      salon({ settings: { sharePlaylists: false, playlistIds: ["p1"] } }),
      salon({ pro: true }),
    ]) {
      m.calls.length = 0;
      await syncShared(s, NOW);
      expect(m.calls).toEqual(
        expect.arrayContaining([["delete"], ["eq", "salon_code", "K7P2QX"]]),
      );
      expect(m.calls.some(([k]) => k === "upsert")).toBe(false);
    }
  });

  it("jamais plus de 50 playlists", async () => {
    const ids = Array.from({ length: 80 }, (_, i) => `p${i}`);
    await syncShared(
      salon({ settings: { sharePlaylists: true, playlistIds: ids } }),
    );
    const up = m.calls.find(([k]) => k === "upsert");
    expect(up[1].playlist_ids).toHaveLength(50);
  });

  it("base en erreur : journalisée, la soirée continue", async () => {
    m.fail = true;
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await syncShared(salon());
    await syncShared(salon({ pro: true }));
    expect(err.mock.calls.map((c) => c[0])).toEqual([
      "[salon] partage des playlists (écriture):",
      "[salon] partage des playlists (purge):",
      "[salon] partage des playlists (retrait):",
    ]);
    err.mockRestore();
  });

  it("Oui puis Non rapprochés : écritures dans l'ordre, ligne retirée à la fin", async () => {
    const s = salon();
    const a = syncShared(s, NOW);
    s.settings.sharePlaylists = false;
    await Promise.all([a, syncShared(s, NOW)]);
    const ordre = m.calls.filter(([k]) => k === "upsert" || k === "eq");
    // Chaque écriture lit le dernier choix : la première aussi retire
    expect(ordre.map(([k]) => k)).toEqual(["eq", "eq"]);
    expect(m.calls.some(([k]) => k === "upsert")).toBe(false);
  });
});

describe("route /api/salon/depuis", () => {
  it("code mis en capitales, budget par adresse et global", async () => {
    salonRooms.K7P2QX = salon();
    const res = await GET({
      url: new URL("http://x/api/salon/depuis?code=k7p2qx"),
      request: new Request("http://x", {
        headers: { "x-real-ip": "1.2.3.4", "x-forwarded-for": "9.9.9.9" },
      }),
    });
    expect(await res.json()).toEqual({ playlistIds: ["p1", "p2"] });
    expect(rl.map((a) => a[0])).toEqual(["depuis:1.2.3.4", "depuis:*"]);
  });
});
