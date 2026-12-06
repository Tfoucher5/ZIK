import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ list: [], counts: null, fail: false }));
vi.mock("#lib/server/middleware/auth.js", () => ({
  requireAdminToken: async () => ({ id: "admin" }),
  logAdminAction: async () => {},
}));
vi.mock("#lib/server/config.js", () => ({
  getAdminClient: () => ({
    schema: () => ({
      from: () => {
        const q = {
          select: () => q,
          eq: () => q,
          neq: () => q,
          order: () => q,
          limit: async () => ({ data: m.list, error: null }),
        };
        return q;
      },
    }),
  }),
}));
vi.mock("#lib/server/services/admin/issues.js", () => ({
  openIssueCounts: async () => {
    if (m.fail) throw new Error("base indisponible");
    return m.counts;
  },
}));

const { GET } = await import("../+server.js");
const appel = async (qs) =>
  (
    await GET({ url: new URL(`http://x/api/admin/issues?token=t${qs}`) })
  ).json();

beforeEach(() => {
  m.list = [{ id: 1, kind: "video" }];
  m.counts = { all: 412, video: 250, audio: 162, answer: 0 };
  m.fail = false;
});

describe("GET /api/admin/issues", () => {
  it("vue À faire : la liste et les vrais totaux", async () => {
    expect(await appel("")).toEqual({ issues: m.list, counts: m.counts });
  });

  it("pas de totaux pour Réglés ni pour un type demandé", async () => {
    expect((await appel("&status=done")).counts).toBeNull();
    expect((await appel("&kind=video")).counts).toBeNull();
  });

  it("comptage en panne : la liste arrive quand même, l'erreur est notée", async () => {
    m.fail = true;
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await appel("")).toEqual({ issues: m.list, counts: null });
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });
});
