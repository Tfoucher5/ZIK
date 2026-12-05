import { describe, it, expect, beforeEach, vi } from "vitest";

const m = vi.hoisted(() => ({
  list: vi.fn(),
  load: vi.fn(),
  draft: vi.fn(),
  status: vi.fn(),
  log: vi.fn(),
}));

vi.mock("#lib/server/config.js", () => ({
  supabase: {},
  getAdminClient: () => ({}),
}));
vi.mock("#lib/server/middleware/auth.js", () => ({ logAdminAction: m.log }));
vi.mock("#lib/server/services/journal/dossiers.js", () => ({
  listCalls: m.list,
  loadDossier: m.load,
  saveDraft: m.draft,
  setCallStatus: m.status,
  callWindow: ({ requestedAt, closedAt }) => ({
    from: requestedAt - 3_600_000,
    to: closedAt,
  }),
}));

const { load, actions } = await import("../+page.server.js");
const { GET } = await import("../export/+server.js");

const ID = "11111111-2222-4333-8444-555555555555";
const locals = { adminId: "admin-1" };
const url = (q = "") => new URL(`http://x/admin/appels${q}`);
function post(action, champs) {
  const body = new FormData();
  for (const [k, v] of Object.entries(champs)) body.set(k, v);
  return actions[action]({
    request: new Request("http://x/admin/appels", { method: "POST", body }),
    locals,
  });
}

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.list.mockResolvedValue([{ id: ID }, { id: "autre" }]);
  m.load.mockResolvedValue({ call: { id: ID }, events: [] });
});

describe("Admin › Appels", () => {
  it("ouvre le dossier demandé, sinon le plus récent", async () => {
    await load({ url: url(`?id=${ID}`), locals });
    expect(m.load).toHaveBeenCalledWith(ID);
    m.list.mockResolvedValue([{ id: "plus-recent" }]);
    await load({ url: url("?id=pas-un-uuid"), locals });
    expect(m.load).toHaveBeenLastCalledWith("plus-recent");
  });

  it("aucun appel : pas de dossier ; base en panne : message lisible", async () => {
    m.list.mockResolvedValue([]);
    expect(await load({ url: url(), locals })).toEqual({
      calls: [],
      dossier: null,
      error: null,
    });
    m.list.mockRejectedValue(new Error("panne"));
    expect((await load({ url: url(), locals })).error).toBe("panne");
  });

  it("sans session admin : refusé", async () => {
    expect(() => load({ url: url(), locals: {} })).toThrow();
    await expect(GET({ url: url(`?id=${ID}`), locals: {} })).rejects.toThrow();
  });

  it("brouillon, classement et réouverture, notés au journal d'admin", async () => {
    expect(await post("draft", { id: ID, draft: "  Bonjour  " })).toEqual({
      ok: true,
    });
    expect(m.draft).toHaveBeenCalledWith(ID, "Bonjour");
    await post("classer", { id: ID });
    expect(m.status).toHaveBeenCalledWith(ID, "classe");
    await post("rouvrir", { id: ID });
    expect(m.status).toHaveBeenLastCalledWith(ID, "a_traiter");
    expect(m.log.mock.calls.map((c) => c[1])).toEqual([
      "call_draft",
      "call_close",
      "call_reopen",
    ]);
  });

  it("identifiant invalide ou base en échec : rien n'est noté", async () => {
    expect((await post("classer", { id: "x" })).status).toBe(400);
    m.status.mockRejectedValue(new Error("panne"));
    expect((await post("classer", { id: ID })).status).toBe(500);
    expect(m.log).not.toHaveBeenCalled();
  });

  it("export : le journal de la fenêtre du dossier, en pièce jointe", async () => {
    m.load.mockResolvedValue({
      call: {
        id: ID,
        code: "K7P2QX",
        requestedAt: 10_000_000,
        closedAt: 10_000_500,
      },
      events: [
        { seq: 1, t: 1 },
        { seq: 2, t: 10_000_100 },
        { seq: 3, t: 10_000_900 },
      ],
    });
    const res = await GET({ url: url(`?id=${ID}`), locals });
    expect(res.headers.get("content-disposition")).toMatch(
      /appel-K7P2QX-11111111\.json/,
    );
    expect((await res.json()).events.map((e) => e.seq)).toEqual([2]);
    await expect(GET({ url: url("?id=../x"), locals })).rejects.toMatchObject({
      status: 400,
    });
    m.load.mockResolvedValue(null);
    await expect(GET({ url: url(`?id=${ID}`), locals })).rejects.toMatchObject({
      status: 404,
    });
  });
});
