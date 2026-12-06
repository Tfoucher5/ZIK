import { describe, it, expect, beforeEach, vi } from "vitest";

const m = vi.hoisted(() => ({ prep: vi.fn(), log: vi.fn() }));

vi.mock("#lib/server/config.js", () => ({
  supabase: {},
  getAdminClient: () => ({}),
}));
vi.mock("#lib/server/services/music/soundPrep.js", () => ({
  prepareSounds: m.prep,
}));
vi.mock("#lib/server/middleware/auth.js", () => ({ logAdminAction: m.log }));

const { actions } = await import("../+page.server.js");
const envoi = () =>
  actions.soundPrep({
    request: new Request("http://x/admin/reglages", { method: "POST" }),
    locals: { adminId: "admin-1" },
  });

describe("action « Préparer des sons maintenant »", () => {
  beforeEach(() => {
    m.prep.mockReset();
    m.log.mockReset().mockResolvedValue();
  });

  it("lot forcé, résultat rendu et noté au journal", async () => {
    const lot = { prepared: 40, found: 31, stopped: null };
    m.prep.mockResolvedValue(lot);
    expect(await envoi()).toEqual({ soundPrep: lot });
    expect(m.prep).toHaveBeenCalledWith({ force: true });
    expect(m.log).toHaveBeenCalledWith(
      "admin-1",
      "sound_prep",
      null,
      "site",
      lot,
    );
  });

  it("base en échec : erreur 500 lisible, rien au journal", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    m.prep.mockRejectedValue(new Error("panne"));
    const res = await envoi();
    expect(res.status).toBe(500);
    expect(res.data).toEqual({
      soundPrepError: "Préparation interrompue, réessaie.",
    });
    expect(m.log).not.toHaveBeenCalled();
  });
});
