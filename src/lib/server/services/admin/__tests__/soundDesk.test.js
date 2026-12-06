import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  log: [],
  res: {},
  rpc: [],
  preview: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("../../../config.js", async () =>
  (await import("./fakeSoundDb.js")).fakeSoundDb(m),
);
vi.mock("../../../middleware/auth.js", () => ({ logAdminAction: m.audit }));
vi.mock("../../music/deezer.js", () => ({
  fetchDeezerTrackPreview: m.preview,
  parseExpFromUrl: (u) => Number(/exp=(\d+)/.exec(u)?.[1]) || null,
}));

const { deskPage, chooseSound, skipSound, freshPreview } =
  await import("../soundDesk.js");

const T = "00000000-0000-4000-8000-000000000001";
const before = {
  title: "Tchikita",
  deezer_id: null,
  deezer_checked_at: null,
  preview_url: null,
  preview_expires_at: null,
  youtube_id: "yt1",
  video_cache_id: null,
  video_refused_id: null,
  video_search_at: null,
  sound_skipped_at: null,
};
const ops = () => m.log.map((q) => `${q.table}:${q.op}`);

// Dix minutes entre deux tests : le cache des liens d'extrait est vidé
let clock = Date.parse("2026-12-05T20:00:00Z");
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime((clock += 10 * 60 * 1000));
  m.log = [];
  m.rpc = [];
  m.res = {
    "sound_candidates:select": { data: { deezer_id: "42" }, error: null },
    "tracks:select": { data: { ...before }, error: null },
    "track_issues:select": { data: [], error: null },
    "track_issues:update": { data: [{ id: 7, kind: "audio" }], error: null },
  };
  m.preview
    .mockReset()
    .mockResolvedValue("https://cdn/42.mp3?hdnea=exp=1800000000");
  m.audit.mockReset().mockResolvedValue();
});

describe("files du poste", () => {
  it("lit la file et les nombres", async () => {
    m.res["rpc:sound_desk"] = { data: [{ id: T }], error: null };
    m.res["rpc:sound_desk_counts"] = {
      data: { reported: 2, nosound: 5, sure: 1 },
      error: null,
    };
    const r = await deskPage("nosound");
    expect(m.rpc[0]).toEqual([
      "sound_desk",
      { p_file: "nosound", p_limit: 50 },
    ]);
    expect(r).toEqual({
      tracks: [{ id: T }],
      counts: { reported: 2, nosound: 5, sure: 1 },
      error: null,
    });
  });

  it("erreur de base : dite, listes vides", async () => {
    m.res["rpc:sound_desk"] = { data: null, error: { message: "panne" } };
    m.res["rpc:sound_desk_counts"] = { data: null, error: null };
    const r = await deskPage("reported");
    expect(r.error).toBe("panne");
    expect(r.tracks).toEqual([]);
    expect(r.counts).toEqual({ reported: 0, nosound: 0, sure: 0 });
  });

  it("extrait frais : seulement pour un id Deezer", async () => {
    expect(await freshPreview("12; drop")).toBeNull();
    expect(await freshPreview(null)).toBeNull();
    expect(m.preview).not.toHaveBeenCalled();
    expect(await freshPreview("42")).toMatch(/42\.mp3/);
  });

  it("extrait gardé 5 min, absence 30 s : un appel Deezer", async () => {
    await freshPreview("42");
    await freshPreview("42");
    m.preview.mockResolvedValue(null);
    expect(await freshPreview("43")).toBeNull();
    expect(await freshPreview("43")).toBeNull();
    expect(m.preview).toHaveBeenCalledTimes(2);
    vi.setSystemTime((clock += 31_000));
    await freshPreview("43");
    expect(m.preview).toHaveBeenCalledTimes(3);
  });
});

describe("valider un candidat", () => {
  it("le titre prend l'extrait, puis les signalements sont réglés", async () => {
    const r = await chooseSound("adm", { trackId: T, deezerId: "42" });
    expect(ops()).toEqual([
      "sound_candidates:select",
      "tracks:select",
      "track_issues:select",
      "tracks:update",
      "track_issues:update",
    ]);
    const patch = m.log[3].value;
    expect(patch).toMatchObject({
      deezer_id: "42",
      preview_url: "https://cdn/42.mp3?hdnea=exp=1800000000",
      preview_expires_at: new Date(1800000000 * 1000).toISOString(),
    });
    expect(patch).not.toHaveProperty("youtube_id");
    expect(m.log[4].value.status).toBe("fixed");
    expect(m.log[4].filters).toContainEqual(["in", "kind", ["video", "audio"]]);
    expect(r).toMatchObject({ title: "Tchikita", dropVideo: false });
    expect(r.undo).toMatchObject({ trackId: T, issueIds: [7] });
    expect(Object.keys(r.undo.before)).toEqual(Object.keys(patch));
    expect(r.undo.after).toEqual(patch);
    expect(r.undo.before.deezer_id).toBeNull();
    expect(m.audit).toHaveBeenCalledWith("adm", "sound_choose", T, "track", {
      deezer_id: "42",
      dropVideo: false,
    });
  });

  it("vidéo signalée : retirée et refusée", async () => {
    m.res["track_issues:select"] = {
      data: [{ id: 7, kind: "video" }],
      error: null,
    };
    const r = await chooseSound("adm", { trackId: T, deezerId: "42" });
    expect(r.dropVideo).toBe(true);
    expect(m.log[3].value).toMatchObject({
      youtube_id: null,
      video_cache_id: null,
      video_refused_id: "yt1",
      video_cache_duration: null,
    });
    expect(r.undo.before.youtube_id).toBe("yt1");
  });

  it("entrées hostiles : refusées sans requête", async () => {
    for (const body of [
      {},
      { trackId: "x", deezerId: "42" },
      { trackId: T, deezerId: "42 or 1=1" },
      { trackId: T, deezerId: { $gt: 1 } },
    ])
      expect(await chooseSound("adm", body)).toEqual({
        error: "Choix invalide.",
      });
    expect(m.log).toEqual([]);
  });

  it("candidat inconnu ou titre absent : refusé", async () => {
    const body = { trackId: T, deezerId: "42" };
    m.res["tracks:select"] = { data: null, error: null };
    expect((await chooseSound("adm", body)).error).toBe("Titre introuvable.");
    m.res["sound_candidates:select"] = { data: null, error: null };
    expect((await chooseSound("adm", body)).error).toBe(
      "Ce candidat n'existe plus, recharge la page.",
    );
  });

  it("extrait plus donné par Deezer : rien n'est changé", async () => {
    m.preview.mockResolvedValue(null);
    const r = await chooseSound("adm", { trackId: T, deezerId: "42" });
    expect(r.error).toBe("Deezer ne donne plus l'extrait de ce candidat.");
    expect(ops()).not.toContain("tracks:update");
  });

  it.each(["sound_candidates:select", "tracks:select", "tracks:update"])(
    "erreur de base (%s) : remontée, signalements laissés ouverts",
    async (key) => {
      m.res[key] = { data: null, error: { message: "panne" } };
      await expect(
        chooseSound("adm", { trackId: T, deezerId: "42" }),
      ).rejects.toThrow("panne");
      expect(ops()).not.toContain("track_issues:update");
    },
  );
});

describe("ignorer", () => {
  it("le titre sort du poste, signalements ignorés", async () => {
    const r = await skipSound("adm", { trackId: T });
    expect(ops()).toEqual([
      "tracks:select",
      "tracks:update",
      "track_issues:update",
    ]);
    expect(m.log[1].value.sound_skipped_at).toBeTruthy();
    expect(m.log[2].value.status).toBe("ignored");
    expect(r.undo.issueIds).toEqual([7]);
  });

  it("entrée hostile ou titre absent", async () => {
    expect(await skipSound("adm", { trackId: "../x" })).toEqual({
      error: "Choix invalide.",
    });
    m.res["tracks:select"] = { data: null, error: null };
    expect((await skipSound("adm", { trackId: T })).error).toBe(
      "Titre introuvable.",
    );
  });

  it("erreur sur les signalements : remontée", async () => {
    m.res["track_issues:update"] = { data: null, error: { message: "panne" } };
    await expect(skipSound("adm", { trackId: T })).rejects.toThrow("panne");
  });
});
