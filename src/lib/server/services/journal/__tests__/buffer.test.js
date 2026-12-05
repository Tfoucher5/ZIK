import { describe, it, expect, beforeEach, vi } from "vitest";
import { salonJournal } from "../../../state.js";
import {
  MAX_QUEUE,
  enqueueJournal,
  flushJournal,
  purgeJournal,
  resetJournal,
} from "../buffer.js";

function fakeDb(answer = async () => ({ error: null })) {
  const calls = [];
  const client = {
    schema: (s) => ({
      rpc: (fn, args) => {
        calls.push({ schema: s, fn, rows: args?.p_rows });
        const res = answer(args);
        return Object.assign(res, { abortSignal: () => res });
      },
    }),
  };
  return { db: () => client, calls };
}

const row = (seq) => ({
  salon_id: "x",
  salon_code: "ABC234",
  seq,
  type: "note",
});

beforeEach(() => {
  resetJournal();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("tampon du journal des soirées", () => {
  it("écrit tout le tampon dans salon.record_journal puis se vide", async () => {
    for (let i = 1; i <= 3; i++) enqueueJournal(row(i));
    const { db, calls } = fakeDb();
    expect(await flushJournal({ db })).toBe(3);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ schema: "salon", fn: "record_journal" });
    expect(calls[0].rows.map((r) => r.seq)).toEqual([1, 2, 3]);
    expect(salonJournal.queue).toHaveLength(0);
  });

  it("découpe en lots de 1000", async () => {
    for (let i = 1; i <= 2500; i++) enqueueJournal(row(i));
    const { db, calls } = fakeDb();
    expect(await flushJournal({ db })).toBe(2500);
    expect(calls.map((c) => c.rows.length)).toEqual([1000, 1000, 500]);
  });

  it("plein, il jette au lieu de grossir sans fin", () => {
    for (let i = 0; i < MAX_QUEUE; i++) salonJournal.queue.push(row(1));
    expect(enqueueJournal(row(2))).toBe(false);
    expect(salonJournal.dropped).toBe(1);
  });

  it("une base en erreur ou injoignable ne lève jamais : le lot est compté jeté", async () => {
    enqueueJournal(row(1));
    const { db } = fakeDb(async () => ({ error: { message: "boom" } }));
    expect(await flushJournal({ db })).toBe(0);
    expect(salonJournal.dropped).toBe(1);
    expect(salonJournal.lastError).toBe("boom");
    enqueueJournal(row(2));
    const panne = () => {
      throw new Error("fetch failed");
    };
    expect(await flushJournal({ db: panne })).toBe(0);
    expect(salonJournal.flushing).toBe(false);
  });

  it("une écriture encore en cours : le tour suivant attend", async () => {
    enqueueJournal(row(1));
    salonJournal.flushing = true;
    const { db, calls } = fakeDb();
    expect(await flushJournal({ db })).toBe(0);
    expect(calls).toHaveLength(0);
  });

  it("la purge appelle salon.journal_nightly et ne lève jamais", async () => {
    const { db, calls } = fakeDb();
    await purgeJournal(db);
    expect(calls[0]).toMatchObject({ schema: "salon", fn: "journal_nightly" });
    await expect(
      purgeJournal(() => {
        throw new Error("down");
      }),
    ).resolves.toBeUndefined();
  });
});
