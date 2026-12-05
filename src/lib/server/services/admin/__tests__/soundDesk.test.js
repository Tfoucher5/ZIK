import { describe, it, expect, vi, beforeEach } from "vitest";

// Client simulé : chaque requête est notée (table, opération, filtres, valeur)
// et rend la réponse prévue pour « table:opération ».
const m = vi.hoisted(() => ({
  log: [],
  res: {},
  rpc: [],
  preview: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("../../../config.js", () => {
  const query = (table) => {
    const q = { table, op: "select", filters: [], value: null };
    const answer = () => {
      m.log.push(q);
      const r = m.res[`${table}:${q.op}`];
      return typeof r === "function"
        ? r(q)
        : (r ?? { data: null, error: null });
    };
    for (const f of ["eq", "neq", "in"])
      q[f] = (...a) => (q.filters.push([f, ...a]), q);
    q.select = () => q;
    q.update = (v) => ((q.op = "update"), (q.value = v), q);
    q.maybeSingle = async () => answer();
    q.then = (ok, ko) => Promise.resolve(answer()).then(ok, ko);
    return q;
  };
  return {
    getAdminClient: () => ({
      schema: () => ({
        from: query,
        rpc: (name, args) => {
          m.rpc.push([name, args]);
          const r = m.res[`rpc:${name}`] ?? { data: [], error: null };
          return name === "sound_desk_counts"
            ? { maybeSingle: async () => r }
            : Promise.resolve(r);
        },
      }),
    }),
  };
});
vi.mock("../../../middleware/auth.js", () => ({ logAdminAction: m.audit }));
vi.mock("../../music/deezer.js", () => ({
  fetchDeezerTrackPreview: m.preview,
  parseExpFromUrl: (u) => Number(/exp=(\d+)/.exec(u)?.[1]) || null,
}));

const { deskPage, chooseSound, skipSound, undoSound, freshPreview } =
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

beforeEach(() => {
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
    expect(r.undo.before).not.toHaveProperty("title");
    expect(r.undo.before.youtube_id).toBe("yt1");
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
    });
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

describe("annuler", () => {
  const snap = { ...before };
  delete snap.title;

  it("remet les champs et rouvre les signalements", async () => {
    m.res["track_issues:update"] = { data: null, error: null };
    expect(
      await undoSound("adm", { trackId: T, before: snap, issueIds: [7, 8] }),
    ).toEqual({ ok: true });
    expect(m.log[0].value).toEqual(snap);
    expect(m.log[1].value).toEqual({ status: "open", resolved_at: null });
    expect(m.log[1].filters).toEqual([
      ["eq", "id", 7],
      ["eq", "track_id", T],
      ["neq", "status", "open"],
    ]);
    expect(m.audit).toHaveBeenCalledWith("adm", "sound_undo", T, "track", {
      reopened: 2,
    });
  });

  it("champ en trop ignoré : seuls les champs du son sont remis", async () => {
    await undoSound("adm", {
      trackId: T,
      before: { ...snap, title: "x", role: "admin" },
    });
    expect(m.log[0].value).toEqual(snap);
  });

  it("signalement du même type déjà rouvert : sans erreur", async () => {
    m.res["track_issues:update"] = { data: null, error: { code: "23505" } };
    expect(
      await undoSound("adm", { trackId: T, before: snap, issueIds: [7] }),
    ).toEqual({ ok: true });
    expect(m.audit.mock.calls[0][4]).toEqual({ reopened: 0 });
  });

  it("autre erreur : remontée", async () => {
    m.res["track_issues:update"] = {
      data: null,
      error: { code: "XX", message: "panne" },
    };
    await expect(
      undoSound("adm", { trackId: T, before: snap, issueIds: [7] }),
    ).rejects.toThrow("panne");
  });

  it("entrées hostiles : refusées sans requête", async () => {
    for (const body of [
      { trackId: T },
      { trackId: T, before: null },
      { trackId: T, before: { ...snap, youtube_id: 5 } },
      { trackId: T, before: { ...snap, youtube_id: "x".repeat(2001) } },
      { trackId: T, before: snap, issueIds: "7" },
      { trackId: T, before: snap, issueIds: [-1] },
      { trackId: T, before: snap, issueIds: ["7"] },
      { trackId: T, before: snap, issueIds: Array(21).fill(1) },
      { trackId: "x", before: snap },
    ])
      expect(await undoSound("adm", body)).toEqual({
        error: "Annulation impossible.",
      });
    expect(m.log).toEqual([]);
  });
});
