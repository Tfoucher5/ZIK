import { describe, it, expect, vi } from "vitest";

const desk = vi.hoisted(() =>
  vi.fn(async () => ({ tracks: [], counts: {}, error: null })),
);
vi.mock("#lib/server/services/admin/soundDesk.js", () => ({
  deskPage: desk,
  FILES: ["reported", "nosound", "sure"],
}));

const { load } = await import("../+page.server.js");
const run = (q, locals = { adminId: "adm" }) =>
  load({ url: new URL(`http://x/admin/reparer/son${q}`), locals });

describe("poste du son : chargement", () => {
  it("file de l'adresse, Signalés par défaut ou si inconnue", async () => {
    expect((await run("?f=sure")).file).toBe("sure");
    expect(desk).toHaveBeenLastCalledWith("sure");
    expect((await run("")).file).toBe("reported");
    expect((await run("?f=drop")).file).toBe("reported");
  });

  it("réservé aux admins", async () => {
    await expect((async () => run("", {}))()).rejects.toMatchObject({
      status: 403,
    });
  });
});
