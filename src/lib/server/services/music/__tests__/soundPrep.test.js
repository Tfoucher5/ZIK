import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const m = vi.hoisted(() => ({
  fetch: vi.fn(),
  queue: [],
  errors: {},
  ops: [],
  rooms: {},
}));

vi.mock("../deezerClient.js", () => ({ deezerFetch: m.fetch }));
vi.mock("../../../state.js", () => ({ salonRooms: m.rooms }));
vi.mock("../../../config.js", () => {
  const done = (op, ...rest) => {
    m.ops.push([op, ...rest]);
    return { error: m.errors[op] ?? null };
  };
  return {
    getAdminClient: () => ({
      schema: () => ({
        rpc: async (name, args) => {
          m.ops.push(["rpc", name, args]);
          return { data: m.queue, error: m.errors.rpc ?? null };
        },
        from: (table) => ({
          upsert: async (rows, opts) => done("upsert", table, rows, opts),
          delete: () => {
            const q = { filters: [] };
            q.eq = (c, v) => (q.filters.push(["eq", c, v]), q);
            q.not = (c, o, v) => (q.filters.push(["not", c, o, v]), q);
            q.then = (ok) => ok(done("delete", table, q.filters));
            return q;
          },
          update: (v) => ({
            eq: async (_c, id) => done("update", table, id, v),
          }),
        }),
      }),
    }),
  };
});

const { prepareSounds, candidatesOf, isNight, nextDelay, startSoundPrep } =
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
const NIGHT = new Date("2026-12-05T03:00:00Z");
const DAY = new Date("2026-12-05T12:00:00Z");

beforeEach(() => {
  m.fetch.mockReset();
  m.queue = [track];
  m.errors = {};
  m.ops = [];
  for (const k of Object.keys(m.rooms)) delete m.rooms[k];
  globalThis.__zik_soundPrep.busy = false;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("candidats du son (Deezer seul)", () => {
  it("classe par score, le bon extrait en premier, sans garder le lien signé", async () => {
    m.fetch.mockResolvedValue(
      deezer([
        row(2, "Karaoke Hits", "Tchikita (Karaoke Version)"),
        row(1, "JuL", "Tchikita"),
        row(3, "JuL", "Tchikita", { title_version: "(Live)" }),
      ]),
    );
    const c = await candidatesOf(track);
    expect(c.map((x) => x.deezer_id)).toEqual(["1", "3", "2"]);
    expect(c[0]).toMatchObject({ rank: 1, track_id: "t1", has_preview: true });
    expect(c[0]).not.toHaveProperty("preview_url");
    expect(c[0].score).toBeGreaterThanOrEqual(90);
    expect(c[1].reasons).toContain("version Live");
    expect(m.fetch.mock.calls[0][1]).toEqual({ bulk: true });
  });

  it("cherche avec l'artiste principal", async () => {
    m.fetch.mockResolvedValue(deezer([]));
    await candidatesOf({
      id: "t",
      artist: "David Guetta feat. Sia",
      title: "Titanium",
    });
    expect(decodeURIComponent(m.fetch.mock.calls[0][0])).toContain(
      "q=David Guetta Titanium",
    );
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

  it("quota Deezer : arrêt ; autre refus : aucun candidat", async () => {
    m.fetch.mockResolvedValue({ error: { code: 4 } });
    await expect(candidatesOf(track)).rejects.toThrow("quota");
    m.fetch.mockResolvedValue({ error: { code: 800 } });
    expect(await candidatesOf(track)).toEqual([]);
  });

  it("Deezer occupé (700) : lot arrêté, rien effacé ni marqué", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    m.fetch.mockResolvedValue({ error: { code: 700 } });
    const r = await prepareSounds({ force: true });
    expect(r.stopped).toBe("deezer");
    expect(m.ops.map((o) => o[0])).toEqual(["rpc"]);
  });
});

describe("préparation de nuit", () => {
  it("nuit de 2 h à 7 h, heure de Paris", () => {
    expect(isNight(DAY)).toBe(false);
    expect(isNight(NIGHT)).toBe(true);
    expect(isNight(new Date("2026-12-05T00:59:00Z"))).toBe(false);
    expect(isNight(new Date("2026-12-05T01:00:00Z"))).toBe(true);
    expect(isNight(new Date("2026-12-05T06:00:00Z"))).toBe(false);
    expect(isNight(new Date("2026-07-05T00:30:00Z"))).toBe(true);
  });

  it("le jour, rien sans force : ni base ni Deezer", async () => {
    vi.useFakeTimers({ now: DAY, toFake: ["Date"] });
    expect(await prepareSounds()).toEqual({
      prepared: 0,
      found: 0,
      stopped: "day",
    });
    expect(m.ops).toEqual([]);
    expect(m.fetch).not.toHaveBeenCalled();
  });

  it("la nuit, travaille sans force", async () => {
    vi.useFakeTimers({ now: NIGHT, toFake: ["Date"] });
    m.fetch.mockResolvedValue(deezer([row(1, "JuL", "Tchikita")]));
    expect((await prepareSounds()).prepared).toBe(1);
  });

  it("écrit les nouveaux candidats, retire les anciens, marque le titre", async () => {
    m.fetch.mockResolvedValue(
      deezer([row(1, "JuL", "Tchikita"), row(5, "JuL", "Tchikita 2")]),
    );
    const r = await prepareSounds({ force: true });
    expect(r).toEqual({ prepared: 1, found: 1, stopped: null });
    expect(m.ops.map((o) => o.slice(0, 2))).toEqual([
      ["rpc", "sound_prep_queue"],
      ["upsert", "sound_candidates"],
      ["delete", "sound_candidates"],
      ["update", "tracks"],
    ]);
    expect(m.ops[2][2]).toEqual([
      ["eq", "track_id", "t1"],
      ["not", "deezer_id", "in", "(1,5)"],
    ]);
    expect(m.ops[3][3].sound_prepared_at).toBeTruthy();
    expect(m.ops[1][2][0].prepared_at).toBeTruthy();
  });

  it("aucun résultat : anciens retirés, titre marqué", async () => {
    m.fetch.mockResolvedValue(deezer([]));
    const r = await prepareSounds({ force: true });
    expect(r).toMatchObject({ prepared: 1, found: 0 });
    expect(m.ops.map((o) => o[0])).toEqual(["rpc", "delete", "update"]);
    expect(m.ops[1][2]).toEqual([["eq", "track_id", "t1"]]);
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

  it("Deezer indisponible : arrêt journalisé, titre repris plus tard", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    m.fetch.mockRejectedValue(new Error("Deezer HTTP 500"));
    const r = await prepareSounds({ force: true });
    expect(r.stopped).toBe("deezer");
    expect(warn).toHaveBeenCalledWith(
      "[son] Deezer indisponible :",
      "Deezer HTTP 500",
    );
    expect(m.ops.some((o) => o[0] === "update")).toBe(false);
  });

  it.each(["rpc", "upsert", "delete", "update"])(
    "erreur de base (%s) : remontée, verrou rendu",
    async (op) => {
      m.fetch.mockResolvedValue(deezer([row(1, "JuL", "Tchikita")]));
      m.errors[op] = { message: `panne ${op}` };
      await expect(prepareSounds({ force: true })).rejects.toThrow(
        `panne ${op}`,
      );
      expect(globalThis.__zik_soundPrep.busy).toBe(false);
    },
  );

  it("deux préparations à la fois : la seconde attend son tour", async () => {
    let release;
    m.fetch.mockReturnValue(new Promise((ok) => (release = ok)));
    const first = prepareSounds({ force: true });
    await vi.waitFor(() => expect(m.fetch).toHaveBeenCalled());
    expect(await prepareSounds({ force: true })).toMatchObject({
      stopped: "busy",
    });
    release(deezer([]));
    expect((await first).prepared).toBe(1);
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

describe("boucle de fond", () => {
  it("rythme : pause de 30 min le jour et quand la file est vide", () => {
    expect(nextDelay({ stopped: "day" })).toBe(30 * 60 * 1000);
    expect(nextDelay({ stopped: "empty" })).toBe(30 * 60 * 1000);
    expect(nextDelay({ stopped: null })).toBe(60 * 1000);
    expect(nextDelay({ stopped: "deezer" })).toBe(60 * 1000);
  });

  it("ne tourne pas hors de Railway", () => {
    vi.useFakeTimers();
    vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "");
    startSoundPrep();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("une erreur ne casse pas la boucle", async () => {
    vi.useFakeTimers({ now: NIGHT });
    vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "test");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    m.errors.rpc = { message: "panne" };
    startSoundPrep();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(warn).toHaveBeenCalledWith("[son]", "panne");
    m.errors = {};
    m.fetch.mockResolvedValue(deezer([row(1, "JuL", "Tchikita")]));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(log).toHaveBeenCalledWith(
      "[son] 1 titres préparés, 1 avec candidats",
    );
  });

  it("le jour : une seule vérification par demi-heure", async () => {
    vi.useFakeTimers({ now: DAY });
    vi.stubEnv("RAILWAY_ENVIRONMENT_NAME", "test");
    startSoundPrep();
    await vi.advanceTimersByTimeAsync(60_000);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(m.ops).toEqual([]);
    expect(vi.getTimerCount()).toBe(1);
  });
});
