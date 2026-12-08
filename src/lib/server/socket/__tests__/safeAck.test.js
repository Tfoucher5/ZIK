import { describe, it, expect, vi } from "vitest";
import { safe, int } from "../safe.js";
import { salonRooms, salonJournal } from "../../state.js";

const enregistre = (schema, fn, socket = {}) => {
  let handler;
  safe({ ...socket, on: (_, h) => (handler = h) }, "test", schema, fn);
  return handler;
};

describe("safe et l'accusé de réception", () => {
  it("payload invalide : l'accusé part avec invalid_payload, le handler ne tourne pas", async () => {
    const fn = vi.fn();
    const ack = vi.fn();
    await enregistre({ choiceIndex: int(0, 3) }, fn)({ choiceIndex: 9 }, ack);
    expect(fn).not.toHaveBeenCalled();
    expect(ack).toHaveBeenCalledWith({ ok: false, code: "invalid_payload" });
  });

  it("accusé sans payload : reconnu comme dernier argument", async () => {
    const ack = vi.fn();
    await enregistre({ choiceIndex: int(0, 3) }, vi.fn())(ack);
    expect(ack).toHaveBeenCalledWith({ ok: false, code: "invalid_payload" });
    const ok = vi.fn();
    await enregistre({}, (_, reply) => reply(1))(ok);
    expect(ok).toHaveBeenCalledWith(1);
  });

  it("exception du handler : l'accusé part avec server_error", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const ack = vi.fn();
    await enregistre({}, () => {
      throw new Error("boom");
    })({}, ack);
    expect(ack).toHaveBeenCalledWith({ ok: false, code: "server_error" });
    errors.mockRestore();
  });

  it("exception dans un salon : notée dans son journal, sans le message d'erreur", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    salonRooms.ERR234 = { code: "ERR234" };
    salonJournal.queue.length = 0;
    await enregistre(
      {},
      () => {
        throw new Error("secret");
      },
      { salonCode: "ERR234" },
    )({}, vi.fn());
    expect(salonJournal.queue).toEqual([
      expect.objectContaining({
        salon_code: "ERR234",
        type: "erreur",
        data: { handler: "test" },
        text: null,
      }),
    ]);
    delete salonRooms.ERR234;
    errors.mockRestore();
  });

  it("exception après avoir répondu : pas de second accusé", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const ack = vi.fn();
    await enregistre({}, (_, reply) => {
      reply(2);
      throw new Error("boom");
    })({}, ack);
    expect(ack.mock.calls).toEqual([[2]]);
    errors.mockRestore();
  });

  it("payload valide : le handler reçoit les données et répond", async () => {
    const ack = vi.fn();
    await enregistre({ choiceIndex: int(0, 3) }, ({ choiceIndex }, reply) =>
      reply(choiceIndex),
    )({ choiceIndex: 2 }, ack);
    expect(ack).toHaveBeenCalledWith(2);
  });

  it("sans accusé, un refus ne lève rien", async () => {
    await expect(
      enregistre({ choiceIndex: int(0, 3) }, vi.fn())({ choiceIndex: 9 }),
    ).resolves.toBeUndefined();
  });
});
