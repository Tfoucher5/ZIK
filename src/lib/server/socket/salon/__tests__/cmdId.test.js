import { describe, it, expect, vi, afterEach } from "vitest";
import { safe } from "../../safe.js";
import { salonRooms } from "../../../state.js";
import { cmdIdOf } from "../actor.js";

// Renvoi sûr : un écran qui renvoie une commande avec le même cmdId (accusé
// perdu sur un réseau qui coupe) reçoit la première réponse, sans rejouer
const branche = (socket, nom, fn) => {
  let handler;
  safe({ ...socket, on: (_, h) => (handler = h) }, nom, {}, fn);
  return handler;
};
const ID = "c-81f2abcd";

afterEach(() => delete salonRooms.CMD234);

describe("commandes idempotentes (cmdId)", () => {
  const salon = () => (salonRooms.CMD234 = { code: "CMD234" });
  const socket = { salonCode: "CMD234" };

  it("même cmdId renvoyé : la commande ne compte qu'une fois, même réponse", async () => {
    salon();
    let n = 0;
    const handler = branche(socket, "salon_adjust_score", (_, reply) =>
      reply({ ok: true, n: ++n }),
    );
    const a1 = vi.fn();
    const a2 = vi.fn();
    await handler({ cmdId: ID }, a1);
    await handler({ cmdId: ID }, a2);
    expect(n).toBe(1);
    expect(a2).toHaveBeenCalledWith({ ok: true, n: 1 });
    await handler({ cmdId: "c-autre-123" }, vi.fn());
    expect(n).toBe(2);
  });

  it("renvoi pendant que la première attend encore : réponse après elle, sans rejouer", async () => {
    salon();
    let fin;
    let n = 0;
    const handler = branche(socket, "salon_adjust_score", async (_, reply) => {
      n++;
      await new Promise((r) => (fin = r));
      reply("fait");
    });
    const a2 = vi.fn();
    const p1 = handler({ cmdId: ID }, vi.fn());
    const p2 = handler({ cmdId: ID }, a2);
    fin();
    await Promise.all([p1, p2]);
    expect(n).toBe(1);
    expect(a2).toHaveBeenCalledWith("fait");
  });

  it("sans cmdId, ou hors file : comme avant, chaque envoi compte", async () => {
    salon();
    let n = 0;
    const regie = branche(socket, "salon_adjust_score", () => n++);
    await regie({});
    await regie({});
    const arrivee = branche(socket, "salon_join_player", () => n++);
    await arrivee({ cmdId: ID });
    await arrivee({ cmdId: ID });
    expect(n).toBe(4);
  });

  it("deux salons : le même cmdId ne se mélange pas", async () => {
    salon();
    salonRooms.CMD999 = { code: "CMD999" };
    let n = 0;
    branche(socket, "salon_adjust_score", () => n++)({ cmdId: ID });
    branche(
      { salonCode: "CMD999" },
      "salon_adjust_score",
      () => n++,
    )({
      cmdId: ID,
    });
    expect(n).toBe(2);
    delete salonRooms.CMD999;
  });

  it("au-delà de 200 commandes retenues, les plus anciennes sont oubliées", async () => {
    salon();
    let n = 0;
    const handler = branche(socket, "salon_adjust_score", () => n++);
    for (let i = 0; i < 201; i++) await handler({ cmdId: `cmd-${1000 + i}` });
    await handler({ cmdId: "cmd-1200" });
    expect(n).toBe(201);
    await handler({ cmdId: "cmd-1000" });
    expect(n).toBe(202);
  });

  it("entrées hostiles : cmdId mal formé ignoré", () => {
    for (const p of [
      null,
      "texte",
      { cmdId: 12345678 },
      { cmdId: "court" },
      { cmdId: "x".repeat(65) },
      { cmdId: "a b c d e f g h" },
      { cmdId: { toString: () => "c-81f2abcd" } },
    ])
      expect(cmdIdOf(p), JSON.stringify(p)).toBe(null);
    expect(cmdIdOf({ cmdId: ID })).toBe(ID);
  });
});
