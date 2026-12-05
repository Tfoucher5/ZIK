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
  callWindow,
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

  it("charge tout le journal du salon par pages de 1000", async () => {
    rows.calls = () => ({ data: ROW, error: null });
    rows.events = (q) => {
      const [from] = q.args("range");
      const n = from === 0 ? 1000 : 3;
      return {
        data: Array.from({ length: n }, (_, i) => ({
          seq: from + i + 1,
          at: ROW.requested_at,
          type: "note",
          text: null,
          data: {},
        })),
        error: null,
      };
    };
    const d = await loadDossier("c1");
    expect(d.events).toHaveLength(1003);
    expect(d.events[0]).toEqual({
      seq: 1,
      t: Date.parse(ROW.requested_at),
      type: "note",
      text: null,
      data: {},
    });
    expect(m.db.of("events").every((q) => q.has("eq", "salon_id", "s1"))).toBe(
      true,
    );
  });

  it("dossier inconnu : null", async () => {
    rows.calls = () => ({ data: null, error: null });
    expect(await loadDossier("x")).toBeNull();
  });

  it("fenêtre : une heure avant l'appel, jusqu'à la fermeture ou 12 h", () => {
    const t = Date.parse(ROW.requested_at);
    expect(callWindow({ requestedAt: t, closedAt: t + 5 })).toEqual({
      from: t - 3_600_000,
      to: t + 5,
    });
    expect(callWindow({ requestedAt: t, closedAt: null }).to).toBe(
      t + 12 * 3_600_000,
    );
  });

  it("brouillon, classement et réouverture", async () => {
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
  });

  it("compte les appels sans réponse ni classement", async () => {
    rows.calls = () => ({ count: 4, error: null });
    expect(await unansweredCount()).toBe(4);
  });
});
