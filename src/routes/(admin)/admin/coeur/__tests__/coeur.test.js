import { describe, it, expect, beforeEach, vi } from "vitest";

const m = vi.hoisted(() => ({
  list: vi.fn(),
  heart: vi.fn(),
  export: vi.fn(),
}));

vi.mock("#lib/server/config.js", () => ({
  supabase: {},
  getAdminClient: () => ({}),
}));
vi.mock("#lib/server/socket/salon/heart.js", async (orig) => ({
  codeOf: (await orig()).codeOf,
  heartList: m.list,
  salonHeart: m.heart,
}));
vi.mock("#lib/server/services/journal/dossiers.js", () => ({
  exportSalon: m.export,
}));

const { salonRooms } = await import("#lib/server/state.js");
const { load } = await import("../+page.server.js");
const { GET } = await import("../export/+server.js");

const locals = { adminId: "admin-1" };
const url = (q = "") => new URL(`http://x/admin/coeur${q}`);

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  for (const k of Object.keys(salonRooms)) delete salonRooms[k];
  m.list.mockReturnValue([{ code: "APPEL1" }, { code: "CALME1" }]);
  m.heart.mockImplementation((c) => (c ? { code: c } : null));
});

describe("Admin › Cœur", () => {
  it("ouvre le salon demandé ; sans code, fixe dans l'adresse celui qui appelle", async () => {
    expect((await load({ url: url("?code=calme1"), locals })).heart).toEqual({
      code: "CALME1",
    });
    await expect(load({ url: url(), locals })).rejects.toMatchObject({
      status: 307,
      location: "/admin/coeur?code=APPEL1",
    });
  });

  it("salon fermé ou code hostile : le dit, sans planter", async () => {
    m.heart.mockReturnValue(null);
    expect(await load({ url: url("?code=FINI12"), locals })).toMatchObject({
      heart: null,
      gone: "FINI12",
    });
    expect(m.heart).toHaveBeenLastCalledWith("FINI12");
    expect((await load({ url: url("?code=<script>"), locals })).gone).toBe("?");
    expect(m.heart).toHaveBeenLastCalledWith(null);
  });

  it("aucun salon ouvert : rien à montrer", async () => {
    m.list.mockReturnValue([]);
    expect(await load({ url: url(), locals })).toEqual({
      salons: [],
      heart: null,
      gone: null,
    });
  });

  it("refuse la page à qui n'est pas admin", () => {
    expect(() => load({ url: url(), locals: {} })).toThrow();
  });

  it("export : le journal anonymisé du salon ouvert, en pièce jointe", async () => {
    salonRooms.K7P2QX = { journalId: "abcdef12-0000-4000-8000-000000000000" };
    m.export.mockResolvedValue({ salon: "K7P2QX", events: [] });
    const res = await GET({ url: url("/export?code=k7p2qx"), locals });
    expect(m.export).toHaveBeenCalledWith(
      salonRooms.K7P2QX.journalId,
      "K7P2QX",
    );
    expect(res.headers.get("content-disposition")).toBe(
      'attachment; filename="salon-K7P2QX-abcdef12.json"',
    );
  });

  it("export : salon fermé, sans journal ou code hostile, 404", async () => {
    salonRooms.VIDE12 = {};
    for (const q of ["?code=FINI12", "?code=VIDE12", "?code=../x", ""])
      await expect(
        GET({ url: url(`/export${q}`), locals }),
      ).rejects.toMatchObject({ status: 404 });
    expect(m.export).not.toHaveBeenCalled();
  });

  it("export réservé aux admins", async () => {
    await expect(
      GET({ url: url("/export?code=K7P2QX"), locals: {} }),
    ).rejects.toMatchObject({ status: 403 });
  });
});
