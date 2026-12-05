import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  choose: vi.fn(),
  skip: vi.fn(),
  undo: vi.fn(),
  preview: vi.fn(),
}));
vi.mock("#lib/server/services/admin/soundDesk.js", () => ({
  chooseSound: m.choose,
  skipSound: m.skip,
  undoSound: m.undo,
  freshPreview: m.preview,
}));

const { GET, POST } = await import("../+server.js");
const admin = { adminId: "adm" };
const post = (body, locals = admin) =>
  POST({
    request: new Request("http://x/api/admin/son", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    locals,
  });

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
});

describe("/api/admin/son", () => {
  it("réservé aux admins", async () => {
    await expect(post({ action: "choose" }, {})).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      GET({ url: new URL("http://x?id=1"), locals: {} }),
    ).rejects.toMatchObject({
      status: 403,
    });
    expect(m.choose).not.toHaveBeenCalled();
  });

  it("extrait frais", async () => {
    m.preview.mockResolvedValue("https://cdn/1.mp3");
    const r = await GET({ url: new URL("http://x?id=1"), locals: admin });
    expect(await r.json()).toEqual({ url: "https://cdn/1.mp3" });
    expect(m.preview).toHaveBeenCalledWith("1");
  });

  it("chaque action va au bon service, avec l'admin", async () => {
    m.choose.mockResolvedValue({ title: "T", undo: {} });
    const r = await post({ action: "choose", trackId: "t", deezerId: "1" });
    expect(r.status).toBe(200);
    expect(m.choose).toHaveBeenCalledWith("adm", {
      action: "choose",
      trackId: "t",
      deezerId: "1",
    });
    m.skip.mockResolvedValue({ undo: {} });
    await post({ action: "skip", trackId: "t" });
    m.undo.mockResolvedValue({ ok: true });
    await post({ action: "undo", trackId: "t" });
    expect(m.skip).toHaveBeenCalledOnce();
    expect(m.undo).toHaveBeenCalledOnce();
  });

  it("refus du service : 400 avec le message", async () => {
    m.choose.mockResolvedValue({ error: "Choix invalide." });
    const r = await post({ action: "choose" });
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "Choix invalide." });
  });

  it("panne : 500 lisible", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    m.skip.mockRejectedValue(new Error("panne"));
    const r = await post({ action: "skip" });
    expect(r.status).toBe(500);
    expect(await r.json()).toEqual({ error: "Enregistrement impossible." });
  });

  it.each([
    ["pas du json"],
    [null],
    [{ action: "constructor" }],
    [{ action: "__proto__" }],
    [{ action: "drop" }],
  ])("corps hostile %j : 400", async (body) => {
    const r = await post(body);
    expect(r.status).toBe(400);
    expect(await r.json()).toEqual({ error: "Action inconnue." });
  });
});
