import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ log: [], res: {}, rpc: [], audit: vi.fn() }));
vi.mock("../../../config.js", async () =>
  (await import("./fakeSoundDb.js")).fakeSoundDb(m),
);
vi.mock("../../../middleware/auth.js", () => ({ logAdminAction: m.audit }));

const { undoSound, undoOf } = await import("../soundUndo.js");

const T = "00000000-0000-4000-8000-000000000001";
const AT = "2026-12-05T20:00:00.000Z";
const choose = {
  trackId: T,
  before: {
    deezer_id: null,
    youtube_id: "dQw4w9WgXcQ",
    video_cache_duration: 212,
  },
  after: { deezer_id: "42", youtube_id: null, video_cache_duration: null },
  issueIds: [7, 8],
};

beforeEach(() => {
  m.log = [];
  m.res = {
    "tracks:select": { data: { title: "T", ...choose.after }, error: null },
    "track_issues:update": { data: null, error: null },
  };
  m.audit.mockReset().mockResolvedValue();
});

describe("de quoi annuler", () => {
  it("seulement les champs changés", () => {
    const u = undoOf(
      T,
      { deezer_id: "1", youtube_id: "x", title: "T" },
      { deezer_id: "2" },
      [{ id: 3 }],
    );
    expect(u).toEqual({
      trackId: T,
      before: { deezer_id: "1" },
      after: { deezer_id: "2" },
      issueIds: [3],
    });
  });
});

describe("annuler", () => {
  it("vérifie l'état, remet les champs changés, rouvre les signalements du son", async () => {
    expect(await undoSound("adm", choose)).toEqual({ ok: true });
    expect(m.log[0].cols).toBe(
      "title, deezer_id, youtube_id, video_cache_duration",
    );
    expect(m.log[1].value).toEqual(choose.before);
    expect(m.log[2].value).toEqual({ status: "open", resolved_at: null });
    expect(m.log[2].filters).toEqual([
      ["eq", "id", 7],
      ["eq", "track_id", T],
      ["in", "kind", ["video", "audio"]],
      ["neq", "status", "open"],
    ]);
    expect(m.audit).toHaveBeenCalledWith("adm", "sound_undo", T, "track", {
      reopened: 2,
    });
  });

  it("dates comparées par l'instant, pas par le texte", async () => {
    m.res["tracks:select"] = {
      data: { sound_skipped_at: "2026-12-05T20:00:00+00:00" },
      error: null,
    };
    const r = await undoSound("adm", {
      trackId: T,
      before: { sound_skipped_at: null },
      after: { sound_skipped_at: AT },
      issueIds: [],
    });
    expect(r).toEqual({ ok: true });
  });

  it("titre changé depuis (vidéo refusée en soirée) : rien n'est écrit", async () => {
    m.res["tracks:select"] = {
      data: { ...choose.after, youtube_id: "autreVideo1" },
      error: null,
    };
    expect(await undoSound("adm", choose)).toEqual({
      error: "Le titre a changé depuis, annulation impossible.",
    });
    expect(m.log.map((q) => q.op)).toEqual(["select"]);
  });

  it("titre absent", async () => {
    m.res["tracks:select"] = { data: null, error: null };
    expect((await undoSound("adm", choose)).error).toBe("Titre introuvable.");
  });

  it("signalement du même type déjà rouvert : sans erreur", async () => {
    m.res["track_issues:update"] = { data: null, error: { code: "23505" } };
    expect(await undoSound("adm", choose)).toEqual({ ok: true });
    expect(m.audit.mock.calls[0][4]).toEqual({ reopened: 0 });
  });

  it("autre erreur : remontée", async () => {
    m.res["track_issues:update"] = {
      data: null,
      error: { code: "XX", message: "panne" },
    };
    await expect(undoSound("adm", choose)).rejects.toThrow("panne");
  });

  it.each([
    ["vide", {}],
    ["titre louche", { ...choose, trackId: "x" }],
    ["sans after", { ...choose, after: undefined }],
    [
      "champ hors son",
      { ...choose, before: { role: "admin" }, after: { role: "x" } },
    ],
    ["clés différentes", { ...choose, after: { deezer_id: "42" } }],
    [
      "vidéo louche",
      {
        ...choose,
        before: { ...choose.before, youtube_id: "javascript:alert(1)" },
      },
    ],
    [
      "lien non https",
      {
        ...choose,
        before: { preview_url: "http://x" },
        after: { preview_url: null },
      },
    ],
    [
      "date fausse",
      {
        ...choose,
        before: { sound_skipped_at: "hier" },
        after: { sound_skipped_at: AT },
      },
    ],
    [
      "durée négative",
      { ...choose, before: { ...choose.before, video_cache_duration: -1 } },
    ],
    [
      "proto",
      { ...choose, before: JSON.parse('{"__proto__":{"x":1}}'), after: {} },
    ],
    ["ids texte", { ...choose, issueIds: ["7"] }],
    [
      "tableau",
      { ...choose, before: { ...choose.before, deezer_id: ["123"] } },
    ],
    [
      "nombre",
      { ...choose, before: { ...choose.before, youtube_id: 12345678 } },
    ],
    [
      "lien en tableau",
      {
        ...choose,
        before: { preview_url: ["https://a", "b"] },
        after: { preview_url: null },
      },
    ],
    ["ids négatifs", { ...choose, issueIds: [-1] }],
    ["trop d'ids", { ...choose, issueIds: Array(21).fill(1) }],
  ])("entrée hostile (%s) : refusée sans requête", async (_n, body) => {
    expect(await undoSound("adm", body)).toEqual({
      error: "Annulation impossible.",
    });
    expect(m.log).toEqual([]);
  });
});
