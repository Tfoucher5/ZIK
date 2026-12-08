import { describe, it, expect, beforeEach, vi } from "vitest";
import { analytics } from "../../../state.js";
import {
  MAX_CLIENT,
  MAX_QUEUE,
  audienceProbe,
  enqueue,
  flush,
  nightly,
  resetAnalytics,
  startAnalytics,
} from "../buffer.js";

// Faux client Supabase : chaque rpc rend la réponse de `answer` (par défaut, ok)
function fakeDb(answer = async () => ({ error: null })) {
  const calls = [];
  const client = {
    schema: (s) => ({
      rpc: (fn, args) => ({
        abortSignal: (signal) => {
          calls.push({ schema: s, fn, rows: args?.p_rows, signal });
          return answer(args);
        },
      }),
    }),
  };
  return { db: () => client, calls };
}

const row = (i) => ({ name: "page_vue", at: new Date(i).toISOString() });

beforeEach(() => {
  resetAnalytics();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("tampon de la mesure d'audience", () => {
  it("groupe tout le tampon en une insertion, puis se vide", async () => {
    for (let i = 0; i < 3; i++) enqueue(row(i));
    const { db, calls } = fakeDb();
    expect(await flush({ db })).toBe(3);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ schema: "ops", fn: "record_events" });
    expect(calls[0].rows).toHaveLength(3);
    expect(calls[0].signal).toBeInstanceOf(AbortSignal);
    expect(analytics.queue).toEqual([]);
    expect(analytics.lastError).toBeNull();
    expect(await flush({ db })).toBe(0);
    expect(calls).toHaveLength(1);
  });

  it("au-delà de 1000 lignes, plusieurs lots", async () => {
    for (let i = 0; i < 2500; i++) enqueue(row(i));
    const { db, calls } = fakeDb();
    expect(await flush({ db })).toBe(2500);
    expect(calls.map((c) => c.rows.length)).toEqual([1000, 1000, 500]);
  });

  it("lot du navigateur refusé en base : les moments des soirées sont écrits quand même", async () => {
    const nav = { ...row(1), visitor: "6f1c2b4e-8d3a-4c5b-9e7f-1a2b3c4d5e6f" };
    enqueue(nav, 0, { client: true });
    enqueue(row(2));
    enqueue(nav, 0, { client: true });
    const { db, calls } = fakeDb(async ({ p_rows }) =>
      p_rows[0].visitor ? { error: { message: "refus" } } : { error: null },
    );
    expect(await flush({ db })).toBe(1);
    expect(calls.map((c) => c.rows.length)).toEqual([1, 2]);
    expect(calls[0].rows[0].visitor).toBeUndefined();
    expect(analytics.dropped).toBe(2);
    expect(analytics.lastError).toBe("refus");
  });

  it("part réservée aux soirées : le navigateur s'arrête avant le plein", () => {
    for (let i = 0; i < MAX_CLIENT; i++)
      expect(enqueue(row(i), 0, { client: true })).toBe(true);
    expect(enqueue(row(0), 0, { client: true })).toBe(false);
    expect(enqueue(row(0))).toBe(true);
    expect(analytics.dropped).toBe(1);
  });

  it("plein : les événements en trop sont jetés et comptés", () => {
    for (let i = 0; i < MAX_QUEUE; i++) expect(enqueue(row(i))).toBe(true);
    expect(enqueue(row(0))).toBe(false);
    expect(analytics.queue).toHaveLength(MAX_QUEUE);
    expect(analytics.dropped).toBe(1);
  });

  it("base en erreur ou trop lente : le lot est jeté, rien ne lève", async () => {
    enqueue(row(1));
    enqueue(row(2));
    const { db } = fakeDb(async () => ({ error: { message: "timeout" } }));
    await expect(flush({ db })).resolves.toBe(0);
    expect(analytics.dropped).toBe(2);
    expect(analytics.lastError).toBe("timeout");
    expect(analytics.queue).toEqual([]);
    expect(analytics.flushing).toBe(false);

    enqueue(row(3));
    const plante = fakeDb(async () => {
      throw new Error("AbortError");
    });
    await expect(flush({ db: plante.db })).resolves.toBe(0);
    expect(analytics.dropped).toBe(3);
  });

  it("un lot raté au milieu : seuls les lots non écrits comptent comme jetés", async () => {
    for (let i = 0; i < 1500; i++) enqueue(row(i));
    let n = 0;
    const { db } = fakeDb(async () =>
      n++ ? { error: { message: "lent" } } : { error: null },
    );
    expect(await flush({ db })).toBe(1000);
    expect(analytics.dropped).toBe(500);
  });

  it("une écriture encore en cours : le tour suivant n'attend pas, le tampon se remplit", async () => {
    enqueue(row(1));
    let release;
    const { db, calls } = fakeDb(
      () => new Promise((r) => (release = () => r({ error: null }))),
    );
    const first = flush({ db });
    enqueue(row(2));
    expect(await flush({ db })).toBe(0);
    expect(analytics.queue).toHaveLength(1);
    release();
    expect(await first).toBe(1);
    expect(calls).toHaveLength(1);
  });

  it("totaux du jour : une fonction en base, une erreur ne lève pas", async () => {
    const fns = [];
    const client = (error) => () => ({
      schema: () => ({
        rpc: async (fn) => {
          fns.push(fn);
          if (error === "throw") throw new Error("réseau");
          return { error };
        },
      }),
    });
    await nightly(client(null));
    await expect(nightly(client({ message: "refus" }))).resolves.toBe(
      undefined,
    );
    await expect(nightly(client("throw"))).resolves.toBe(undefined);
    expect(fns).toEqual(["events_nightly", "events_nightly", "events_nightly"]);
    expect(console.warn).toHaveBeenCalledWith(
      "[mesure]",
      "totaux du jour : refus",
    );
  });

  it("démarre l'envoi toutes les 10 s et les totaux du jour", () => {
    const interval = vi.spyOn(globalThis, "setInterval");
    const timeout = vi.spyOn(globalThis, "setTimeout");
    startAnalytics();
    expect(interval.mock.calls.map((c) => c[1])).toEqual([
      10_000,
      24 * 60 * 60 * 1000,
    ]);
    expect(timeout).toHaveBeenCalledWith(expect.any(Function), 60_000);
    for (const r of [...interval.mock.results, ...timeout.mock.results])
      clearTimeout(r.value);
    interval.mockRestore();
    timeout.mockRestore();
  });
});

describe("sonde « Mesure d'audience »", () => {
  it("rien en attente : ok", async () => {
    expect(await audienceProbe()).toMatchObject({
      result: "ok",
      value: 0,
      detail: "0 en attente",
    });
  });

  it("des événements jetés depuis le passage d'avant : à surveiller, une fois", async () => {
    analytics.dropped = 4;
    const r = await audienceProbe();
    expect(r.result).toBe("warn");
    expect(r.detail).toContain("4 jetés");
    expect((await audienceProbe()).result).toBe("ok");
  });

  it("retard d'écriture au-delà de 30 s : à surveiller, jamais en incident", async () => {
    enqueue(row(1), 1000);
    expect((await audienceProbe(20_000)).result).toBe("ok");
    const r = await audienceProbe(1000 + 10 * 60_000);
    expect(r).toMatchObject({ result: "warn", value: 1 });
  });

  it("dernière écriture en erreur : à surveiller, avec le message", async () => {
    analytics.lastError = "base injoignable";
    analytics.lastMs = 12;
    const r = await audienceProbe();
    expect(r.result).toBe("warn");
    expect(r.detail).toContain("base injoignable");
    expect(r.detail).toContain("12 ms");
  });
});

// Faux client avec la table des comptes admin (profiles.role = 'super_admin')
function staffDb(staff, opts = {}) {
  const base = fakeDb();
  let reads = 0;
  const client = {
    ...base.db(),
    from: (t) => ({
      select: () => ({
        eq: (col, val) => ({
          abortSignal: async () => {
            reads++;
            expect([t, col, val]).toEqual(["profiles", "role", "super_admin"]);
            return opts.fail
              ? { data: null, error: { message: "base lente" } }
              : { data: staff.map((id) => ({ id })), error: null };
          },
        }),
      }),
    }),
  };
  return {
    db: () => client,
    calls: base.calls,
    reads: () => reads,
    fail: (v) => (opts.fail = v),
  };
}

describe("soirées animées par un compte admin", () => {
  const soiree = (host) => ({ ...row(1), name: "soiree_creee", host });

  it("écartées ; le compte de l'hôte ne part jamais en base", async () => {
    enqueue(soiree("admin-1"));
    enqueue(soiree("client-1"));
    enqueue(row(2));
    const { db, calls } = staffDb(["admin-1"]);
    expect(await flush({ db })).toBe(2);
    expect(calls[0].rows).toEqual([
      { name: "soiree_creee", at: row(1).at },
      row(2),
    ]);
    expect(JSON.stringify(calls)).not.toMatch(/host|client-1|admin-1/);
  });

  it("liste des admins relue toutes les 5 min, pas sans soirée dans le tampon", async () => {
    vi.useFakeTimers({ now: 0, toFake: ["Date"] });
    try {
      const s = staffDb(["admin-1"]);
      enqueue(row(1));
      await flush({ db: s.db });
      expect(s.reads()).toBe(0);
      enqueue(soiree("admin-1"));
      await flush({ db: s.db });
      vi.setSystemTime(5 * 60_000 - 1);
      enqueue(soiree("admin-1"));
      await flush({ db: s.db });
      expect(s.reads()).toBe(1);
      vi.setSystemTime(5 * 60_000);
      enqueue(soiree("admin-1"));
      await flush({ db: s.db });
      expect(s.reads()).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("liste périmée puis illisible : la dernière connue écarte encore l'admin", async () => {
    vi.useFakeTimers({ now: 0, toFake: ["Date"] });
    try {
      const s = staffDb(["admin-1"]);
      enqueue(soiree("admin-1"));
      await flush({ db: s.db });
      vi.setSystemTime(10 * 60_000);
      s.fail(true);
      enqueue(soiree("admin-1"));
      enqueue(soiree("client-1"));
      expect(await flush({ db: s.db })).toBe(1);
      expect(s.reads()).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("liste illisible : la soirée est comptée, la mesure ne s'arrête pas", async () => {
    enqueue(soiree("admin-1"));
    const { db, calls } = staffDb([], { fail: true });
    expect(await flush({ db })).toBe(1);
    expect(calls[0].rows).toEqual([{ name: "soiree_creee", at: row(1).at }]);
    expect(analytics.flushing).toBe(false);
  });
});
