import { describe, it, expect, beforeEach, vi } from "vitest";
import { fakeQuery } from "../../__tests__/fakeQuery.js";

const m = vi.hoisted(() => ({ db: null }));
vi.mock("../../../config.js", () => ({ getAdminClient: () => m.db.client }));

const {
  listCalls,
  loadDossier,
  saveDraft,
  setCallStatus,
  unansweredCount,
  exportDossier,
  exportSalon,
} = await import("../dossiers.js");

const ROW = {
  id: "c1",
  salon_id: "s1",
  salon_code: "K7P2QX",
  pro: true,
  message: "plus de son",
  requested_at: "2026-12-04T20:42:00.000Z",
  answered_at: null,
  salon_closed_at: "2026-12-04T21:31:00.000Z",
  status: "a_traiter",
  draft: null,
  handled_at: null,
};
let rows;
beforeEach(() => {
  rows = {};
  m.db = fakeQuery((q) => rows[q.table]?.(q));
});

describe("dossiers d'appel", () => {
  it("liste les appels du plus récent au plus ancien, heures en millisecondes", async () => {
    rows.calls = () => ({ data: [ROW], error: null });
    const [c] = await listCalls();
    expect(c).toMatchObject({
      id: "c1",
      salonId: "s1",
      code: "K7P2QX",
      requestedAt: Date.parse(ROW.requested_at),
      answeredAt: null,
      closedAt: Date.parse(ROW.salon_closed_at),
    });
    const q = m.db.of("calls")[0];
    expect(q.schema).toBe("salon");
    expect(q.has("order", "requested_at")).toBe(true);
  });

  it("une erreur de base remonte", async () => {
    rows.calls = () => ({ data: null, error: { message: "panne" } });
    await expect(listCalls()).rejects.toThrow("panne");
  });

  const page = (from, n, extra = {}) => ({
    data: Array.from({ length: n }, (_, i) => ({
      seq: from + i + 1,
      at: ROW.requested_at,
      type: "note",
      text: null,
      data: {},
      ...extra,
    })),
    error: null,
  });

  it("charge le journal de la fenêtre du dossier, par pages de 1000", async () => {
    rows.calls = () => ({ data: ROW, error: null });
    rows.events = (q) => {
      const [from] = q.args("range");
      return page(from, from === 0 ? 1000 : 3);
    };
    const d = await loadDossier("c1");
    expect(d.truncated).toBe(false);
    expect(d.events).toHaveLength(1003);
    expect(d.events[0]).toEqual({
      seq: 1,
      t: Date.parse(ROW.requested_at),
      type: "note",
      text: null,
      data: {},
    });
    const q = m.db.of("events")[0];
    expect(q.has("eq", "salon_id", "s1")).toBe(true);
    expect(q.has("gte", "at", "2026-12-04T19:42:00.000Z")).toBe(true);
    expect(q.has("lte", "at", ROW.salon_closed_at)).toBe(true);
    expect(q.has("order", "id")).toBe(true);
  });

  it("au-delà de 5000 lignes, le dossier se dit coupé", async () => {
    rows.calls = () => ({ data: ROW, error: null });
    rows.events = (q) => page(q.args("range")[0], 1000);
    const d = await loadDossier("c1");
    expect(d.events).toHaveLength(5000);
    expect(d.truncated).toBe(true);
  });

  it("dossier inconnu : null", async () => {
    rows.calls = () => ({ data: null, error: null });
    expect(await loadDossier("x")).toBeNull();
    expect(await exportDossier("x")).toBeNull();
  });

  it("export : pseudos remplacés, aucun texte libre", async () => {
    rows.calls = () => ({
      data: { ...ROW, draft: "Bonjour Lou" },
      error: null,
    });
    rows.events = () => ({
      data: [
        {
          seq: 1,
          at: ROW.requested_at,
          type: "ecran_arrive",
          text: null,
          data: { pseudo: "Lou" },
        },
        {
          seq: 2,
          at: ROW.requested_at,
          type: "aide_message",
          text: "Lou ne voit rien",
          data: { from: "host" },
        },
        {
          seq: 3,
          at: ROW.requested_at,
          type: "fin_manche",
          text: null,
          data: { premier: "Sam" },
        },
        {
          seq: 4,
          at: ROW.requested_at,
          type: "partie_finie",
          text: null,
          data: {
            podium: [
              ["Sam", 9],
              ["Lou", 3],
            ],
          },
        },
      ],
      error: null,
    });
    const out = await exportDossier("c1");
    expect(out.call.message).toBeUndefined();
    expect(out.call.draft).toBeUndefined();
    expect(out.events.map((e) => e.data)).toEqual([
      { pseudo: "J1" },
      { from: "host" },
      { premier: "J2" },
      {
        podium: [
          ["J2", 9],
          ["J1", 3],
        ],
      },
    ]);
    expect(JSON.stringify(out)).not.toMatch(/Lou|Sam|plus de son/);
  });

  it("export d'un salon ouvert : tout son journal, sans fenêtre, anonymisé", async () => {
    rows.events = () => ({
      data: [
        {
          seq: 1,
          at: ROW.requested_at,
          type: "ecran_arrive",
          text: null,
          data: { pseudo: "Lou" },
        },
        {
          seq: 2,
          at: ROW.requested_at,
          type: "note",
          text: "Lou bloque",
          data: {},
        },
      ],
      error: null,
    });
    const out = await exportSalon("s1", "K7P2QX");
    expect(out).toMatchObject({ salon: "K7P2QX", truncated: false });
    expect(out.events.map((e) => [e.data, e.text])).toEqual([
      [{ pseudo: "J1" }, null],
      [{}, null],
    ]);
    const q = m.db.of("events")[0];
    expect(q.has("eq", "salon_id", "s1")).toBe(true);
    expect(q.has("gte", "at")).toBe(false);
  });

  it("brouillon, classement et réouverture ; dossier inconnu refusé", async () => {
    rows.calls = () => ({ data: [{ id: "c1" }], error: null });
    await saveDraft("c1", "x".repeat(5000));
    await setCallStatus("c1", "classe");
    await setCallStatus("c1", "a_traiter");
    const [draft, classe, rouvert] = m.db.of("calls");
    expect(draft.args("update")[0].draft).toHaveLength(4000);
    expect(classe.args("update")[0].handled_at).toEqual(expect.any(String));
    expect(rouvert.args("update")[0]).toEqual({
      status: "a_traiter",
      handled_at: null,
    });
    await saveDraft("c1", "");
    expect(m.db.of("calls")[3].args("update")[0].draft).toBeNull();
    rows.calls = () => ({ data: [], error: null });
    await expect(setCallStatus("x", "classe")).rejects.toThrow(
      "Dossier introuvable.",
    );
  });

  it("compte les appels sans réponse des soirées finies", async () => {
    rows.calls = () => ({ count: 4, error: null });
    expect(await unansweredCount(Date.parse("2026-12-05T12:00:00Z"))).toBe(4);
    const q = m.db.of("calls")[0];
    expect(q.has("is", "answered_at", null)).toBe(true);
    expect(q.args("or")[0]).toBe(
      "salon_closed_at.not.is.null,requested_at.lt.2026-12-05T00:00:00.000Z",
    );
  });
});
