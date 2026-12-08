import { describe, it, expect, beforeEach, vi } from "vitest";

const ops = [];
let fail = null;
function builder(op, payload) {
  const q = { op, payload, filters: [] };
  ops.push(q);
  const b = {
    eq: (c, v) => (q.filters.push(["eq", c, v]), b),
    is: (c, v) => (q.filters.push(["is", c, v]), b),
    then: (res, rej) =>
      Promise.resolve(
        fail ? { error: { message: fail } } : { error: null },
      ).then(res, rej),
  };
  return b;
}
let throwOnClient = false;
vi.mock("../../../config.js", () => ({
  getAdminClient: () => {
    if (throwOnClient) throw new Error("SUPABASE_SERVICE_KEY manquante");
    return {
      schema: (s) => ({
        from: (t) => ({
          insert: (row) => builder("insert", { s, t, row }),
          update: (row) => builder("update", { s, t, row }),
        }),
      }),
    };
  },
}));

const { openCall, markCallAnswered, closeCallsOf } =
  await import("../calls.js");

const salon = {
  code: "ABC234",
  journalId: "11111111-2222-4333-8444-555555555555",
  hostUserId: "u1",
  pro: true,
};

beforeEach(() => {
  ops.length = 0;
  fail = null;
  throwOnClient = false;
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("dossiers d'appel", () => {
  it("ouvre un dossier dans salon.calls avec le salon, l'hôte et le message", async () => {
    await openCall({ id: "c1", salon, message: "plus de son", at: 0 });
    expect(ops[0].payload).toMatchObject({
      s: "salon",
      t: "calls",
      row: {
        id: "c1",
        salon_id: salon.journalId,
        salon_code: "ABC234",
        host_user_id: "u1",
        pro: true,
        message: "plus de son",
        requested_at: new Date(0).toISOString(),
        answered_at: null,
      },
    });
  });

  it("un appel sans message garde null, un admin déjà là le marque répondu", async () => {
    await openCall({
      id: "c2",
      salon: { code: "ABC234" },
      message: "",
      at: 0,
      answeredAt: 5,
    });
    expect(ops[0].payload.row).toMatchObject({
      message: null,
      host_user_id: null,
      pro: false,
      answered_at: new Date(5).toISOString(),
    });
  });

  it("répondu une seule fois, fermé une seule fois", async () => {
    await markCallAnswered("c1", 0);
    await closeCallsOf(salon.journalId, 0);
    expect(ops[0].filters).toEqual([
      ["eq", "id", "c1"],
      ["is", "answered_at", null],
    ]);
    expect(ops[1].filters).toEqual([
      ["eq", "salon_id", salon.journalId],
      ["is", "salon_closed_at", null],
    ]);
  });

  it("une base en erreur ou une clé absente ne lève jamais", async () => {
    fail = "boom";
    await expect(markCallAnswered("c1")).resolves.toBeUndefined();
    throwOnClient = true;
    await expect(openCall({ id: "c3", salon, at: 0 })).resolves.toBeUndefined();
    expect(console.error).toHaveBeenCalledTimes(2);
  });
});
