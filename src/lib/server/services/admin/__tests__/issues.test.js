import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ rows: [], calls: [], error: null }));
vi.mock("../../../config.js", () => ({
  getAdminClient: () => ({
    schema: (s) => ({
      from: (t) => {
        const call = { s, t, eq: {}, opts: null };
        m.calls.push(call);
        const q = {
          select: (_c, opts) => ((call.opts = opts), q),
          eq: (k, v) => ((call.eq[k] = v), q),
          then: (ok) =>
            ok({
              count: m.rows.filter(
                (r) => r.status === call.eq.status && r.kind === call.eq.kind,
              ).length,
              error: m.error,
            }),
        };
        return q;
      },
    }),
  }),
}));

const { openIssueCounts } = await import("../issues.js");

beforeEach(() => {
  m.calls = [];
  m.error = null;
  m.rows = [
    ...Array(250).fill({ kind: "video", status: "open" }),
    ...Array(162).fill({ kind: "audio", status: "open" }),
    { kind: "answer", status: "fixed" },
  ];
});

describe("openIssueCounts", () => {
  it("compte tous les problèmes ouverts, au-delà des 200 de la liste", async () => {
    expect(await openIssueCounts()).toEqual({
      all: 412,
      video: 250,
      audio: 162,
      answer: 0,
    });
    expect(m.calls).toHaveLength(3);
    for (const c of m.calls) {
      expect(c).toMatchObject({ s: "catalog", t: "track_issues" });
      expect(c.opts).toEqual({ count: "exact", head: true });
      expect(c.eq.status).toBe("open");
    }
  });

  it("remonte l'erreur de la base au lieu d'afficher zéro", async () => {
    m.error = { message: "boom" };
    await expect(openIssueCounts()).rejects.toEqual({ message: "boom" });
  });
});
