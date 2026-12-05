import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  fetch: vi.fn(),
  queue: [],
  rpcError: null,
  ops: [],
  insertError: null,
  rooms: {},
}));

vi.mock("../deezerClient.js", () => ({ deezerFetch: m.fetch }));
vi.mock("../../../state.js", () => ({ salonRooms: m.rooms }));
vi.mock("../../../config.js", () => ({
  getAdminClient: () => ({
    schema: () => ({
      rpc: async (name, args) => {
        m.ops.push(["rpc", name, args]);
        return { data: m.queue, error: m.rpcError };
      },
      from: (table) => ({
        delete: () => ({
          eq: async (_c, id) => {
            m.ops.push(["delete", table, id]);
            return { error: null };
          },
        }),
        insert: async (rows) => {
          m.ops.push(["insert", table, rows]);
          return { error: m.insertError };
        },
        update: (v) => ({
          eq: async (_c, id) => {
            m.ops.push(["update", table, id, v]);
            return { error: null };
          },
        }),
      }),
    }),
  }),
}));

const { prepareSounds, candidatesOf, isNight } =
  await import("../soundPrep.js");

const deezer = (rows) => ({ data: rows });
const row = (id, artist, title, o = {}) => ({
  id,
  artist: { name: artist },
  title_short: title,
  preview: `https://cdn/${id}.mp3`,
  duration: 200,
  album: { cover_medium: "https://cdn/c.jpg" },
  ...o,
});
const track = { id: "t1", artist: "JuL", title: "Tchikita" };

beforeEach(() => {
  m.fetch.mockReset();
  m.queue = [track];
  m.rpcError = null;
  m.insertError = null;
  m.ops = [];
  for (const k of Object.keys(m.rooms)) delete m.rooms[k];
});

describe("candidats du son (Deezer seul)", () => {
  it("classe par score, le bon extrait en premier", async () => {
    m.fetch.mockResolvedValue(
      deezer([
        row(2, "Karaoke Hits", "Tchikita (Karaoke Version)"),
        row(1, "JuL", "Tchikita"),
        row(3, "JuL", "Tchikita", { title_version: "(Live)" }),
      ]),
    );
    const c = await candidatesOf(track);
    expect(c.map((x) => x.deezer_id)).toEqual(["1", "3", "2"]);
    expect(c[0]).toMatchObject({ rank: 1, track_id: "t1", version: null });
    expect(c[0].score).toBeGreaterThanOrEqual(90);
    expect(c[1].reasons).toContain("version Live");
    expect(m.fetch.mock.calls[0][1]).toEqual({ bulk: true });
  });

  it("ignore les ids louches et les doublons", async () => {
    m.fetch.mockResolvedValue(
      deezer([
        row("1; drop", "JuL", "Tchikita"),
        row(1, "JuL", "Tchikita"),
        row(1, "JuL", "Tchikita"),
      ]),
    );
    expect((await candidatesOf(track)).map((x) => x.deezer_id)).toEqual(["1"]);
  });

  it("Deezer en erreur : exception", async () => {
    m.fetch.mockResolvedValue({ error: { code: 4 } });
    await expect(candidatesOf(track)).rejects.toThrow("Deezer 4");
  });
});

describe("préparation de nuit", () => {
  it("le jour, rien sans force", async () => {
    const day = new Date("2026-12-05T12:00:00Z");
    expect(isNight(day)).toBe(false);
    expect(isNight(new Date("2026-12-05T03:00:00Z"))).toBe(true);
  });

  it("remplace les candidats et marque le titre", async () => {
    m.fetch.mockResolvedValue(deezer([row(1, "JuL", "Tchikita")]));
    const r = await prepareSounds({ force: true });
    expect(r).toEqual({ prepared: 1, found: 1, stopped: null });
    expect(m.ops.map((o) => o.slice(0, 2))).toEqual([
      ["rpc", "sound_prep_queue"],
      ["delete", "sound_candidates"],
      ["insert", "sound_candidates"],
      ["update", "tracks"],
    ]);
    expect(m.ops[3][3].sound_prepared_at).toBeTruthy();
  });

  it("aucun résultat : titre marqué quand même, pas d'insert", async () => {
    m.fetch.mockResolvedValue(deezer([]));
    const r = await prepareSounds({ force: true });
    expect(r).toMatchObject({ prepared: 1, found: 0 });
    expect(m.ops.some((o) => o[0] === "insert")).toBe(false);
  });

  it("une manche en cours : arrêt, titre non marqué", async () => {
    m.rooms.ABCD = { game: { phase: "round" } };
    const r = await prepareSounds({ force: true });
    expect(r).toEqual({ prepared: 0, found: 0, stopped: "playing" });
    expect(m.fetch).not.toHaveBeenCalled();
  });

  it("un salon au repos ne bloque pas", async () => {
    m.rooms.ABCD = { game: { phase: "lobby" } };
    m.fetch.mockResolvedValue(deezer([]));
    expect((await prepareSounds({ force: true })).prepared).toBe(1);
  });

  it("Deezer indisponible : arrêt, titre repris plus tard", async () => {
    m.fetch.mockRejectedValue(new Error("Deezer HTTP 500"));
    const r = await prepareSounds({ force: true });
    expect(r.stopped).toBe("deezer");
    expect(m.ops.some((o) => o[0] === "update")).toBe(false);
  });

  it("erreur d'écriture : remontée", async () => {
    m.fetch.mockResolvedValue(deezer([row(1, "JuL", "Tchikita")]));
    m.insertError = { message: "boom" };
    await expect(prepareSounds({ force: true })).rejects.toThrow("boom");
  });

  it("file vide", async () => {
    m.queue = [];
    expect(await prepareSounds({ force: true })).toEqual({
      prepared: 0,
      found: 0,
      stopped: "empty",
    });
  });
});
