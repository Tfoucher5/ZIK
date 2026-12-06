import { describe, it, expect, vi, afterEach } from "vitest";
import { dispatch, enFile, LENTE_MS } from "../actor.js";
import { safe } from "../../safe.js";
import { salonRooms, salonJournal } from "../../../state.js";

const attente = () => {
  let fin;
  const p = new Promise((r) => (fin = r));
  return { p, fin };
};

afterEach(() => vi.useRealTimers());

describe("SalonActor : les commandes d'un salon une par une", () => {
  it("file vide et commande synchrone : elle passe tout de suite", () => {
    const salon = {};
    const vu = [];
    dispatch(salon, () => vu.push(1));
    expect(vu).toEqual([1]);
  });

  it("une commande qui attend fait attendre les suivantes, dans l'ordre", async () => {
    const salon = {};
    const vu = [];
    const a = attente();
    const lente = dispatch(salon, async () => {
      vu.push("début");
      await a.p;
      vu.push("fin");
    });
    const b = dispatch(salon, () => vu.push("b"));
    const c = dispatch(salon, () => vu.push("c"));
    await Promise.resolve();
    expect(vu).toEqual(["début"]);
    a.fin();
    await Promise.all([lente, b, c]);
    expect(vu).toEqual(["début", "fin", "b", "c"]);
    // File vidée : la commande suivante repasse tout de suite
    dispatch(salon, () => vu.push("d"));
    expect(vu.at(-1)).toBe("d");
  });

  it("une commande arrivée pendant la deuxième attente passe après elle", async () => {
    const salon = {};
    const vu = [];
    const a = attente();
    const b = attente();
    dispatch(salon, async () => {
      await a.p;
      vu.push("a");
    });
    const pb = dispatch(salon, async () => {
      vu.push("b début");
      await b.p;
      vu.push("b fin");
    });
    a.fin();
    await vi.waitFor(() => expect(vu).toEqual(["a", "b début"]));
    const pc = dispatch(salon, () => vu.push("c"));
    await Promise.resolve();
    expect(vu).toEqual(["a", "b début"]);
    b.fin();
    await Promise.all([pb, pc]);
    expect(vu).toEqual(["a", "b début", "b fin", "c"]);
  });

  it("commande asynchrone finie avant LENTE_MS : jamais notée lente", async () => {
    vi.useFakeTimers();
    const lente = vi.fn();
    await dispatch({}, async () => {}, lente);
    await vi.advanceTimersByTimeAsync(LENTE_MS * 2);
    expect(lente).not.toHaveBeenCalled();
  });

  it("deux salons ne s'attendent pas", async () => {
    const a = attente();
    dispatch({}, () => a.p);
    const vu = [];
    dispatch({}, () => vu.push("autre salon"));
    expect(vu).toEqual(["autre salon"]);
    a.fin();
  });

  it("une erreur reste à sa commande, la file continue", async () => {
    const salon = {};
    const a = attente();
    const p1 = dispatch(salon, async () => {
      await a.p;
      throw new Error("boom");
    });
    const vu = [];
    const p2 = dispatch(salon, () => vu.push("ensuite"));
    a.fin();
    await expect(p1).rejects.toThrow("boom");
    await p2;
    expect(vu).toEqual(["ensuite"]);
  });

  it("une commande bloquée ne fige pas la soirée : la suivante part après LENTE_MS", async () => {
    vi.useFakeTimers();
    const salon = {};
    const lente = vi.fn();
    dispatch(salon, () => new Promise(() => {}), lente);
    const vu = [];
    const suite = dispatch(salon, () => vu.push("suivante"));
    await vi.advanceTimersByTimeAsync(LENTE_MS - 1);
    expect(vu).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    await suite;
    expect(lente).toHaveBeenCalledOnce();
    expect(vu).toEqual(["suivante"]);
  });
});

describe("safe passe les commandes d'un salon par sa file", () => {
  const branche = (socket, nom, fn) => {
    let handler;
    safe({ ...socket, on: (_, h) => (handler = h) }, nom, {}, fn);
    return handler;
  };

  it("une commande arrivée pendant qu'une autre attend joue après elle", async () => {
    salonRooms.ACT234 = { code: "ACT234" };
    const socket = { salonCode: "ACT234" };
    const a = attente();
    const vu = [];
    const premiere = branche(socket, "salon_volume", async () => {
      await a.p;
      vu.push("a");
    })({});
    const seconde = branche(socket, "salon_tv_volume", () => vu.push("b"))({});
    await Promise.resolve();
    expect(vu).toEqual([]);
    a.fin();
    await Promise.all([premiere, seconde]);
    expect(vu).toEqual(["a", "b"]);
    delete salonRooms.ACT234;
  });

  it("la phase est jugée au tour de la commande, pas à son arrivée", async () => {
    const salon = { code: "PHA234", game: { phase: "summary" } };
    salonRooms.PHA234 = salon;
    const socket = { salonCode: "PHA234" };
    const a = attente();
    const vu = [];
    // La commande en cours fait passer la soirée de la réponse à la manche
    const enCours = branche(socket, "salon_adjust_score", async () => {
      await a.p;
      salon.game = { phase: "round", timerActive: true };
    })({});
    const suivante = vi.fn();
    const refusee = branche(socket, "salon_next_round", () =>
      vu.push("suivante"),
    )({}, suivante);
    // Et l'inverse : refusée à l'arrivée (manche), permise à son tour
    const revelee = branche(socket, "salon_reveal", () => vu.push("révéler"))(
      {},
    );
    a.fin();
    await Promise.all([enCours, refusee, revelee]);
    expect(suivante).toHaveBeenCalledWith(null);
    expect(vu).toEqual(["révéler"]);
    delete salonRooms.PHA234;
  });

  it("erreur après LENTE_MS : journalisée, accusé server_error, la file a continué", async () => {
    vi.useFakeTimers();
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    salonRooms.TAR234 = { code: "TAR234" };
    salonJournal.queue.length = 0;
    const socket = { salonCode: "TAR234" };
    const ack = vi.fn();
    branche(
      socket,
      "salon_report_video",
      () =>
        new Promise((_, rejette) =>
          setTimeout(() => rejette(new Error("tard")), LENTE_MS + 500),
        ),
    )({}, ack);
    const ok = vi.fn();
    branche(socket, "salon_kick", (_, reply) => reply("ok"))({}, ok);
    await vi.advanceTimersByTimeAsync(LENTE_MS);
    expect(ok).toHaveBeenCalledWith("ok");
    expect(ack).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    expect(ack).toHaveBeenCalledWith({ ok: false, code: "server_error" });
    expect(salonJournal.queue.map((e) => e.type)).toEqual(["lente", "erreur"]);
    expect(errors).toHaveBeenCalledOnce();
    errors.mockRestore();
    delete salonRooms.TAR234;
  });

  it.each(["salon_join_player", "presence:hello", "join_room", "disconnect"])(
    "entrées hostiles : %s renvoyé en boucle (réseau lent) ne tient pas la file",
    (nom) => {
      salonRooms.ARR234 = { code: "ARR234" };
      const socket = { salonCode: "ARR234" };
      const lent = attente();
      for (let i = 0; i < 100; i++) branche(socket, nom, () => lent.p)({});
      const vu = [];
      branche(socket, "salon_volume", () => vu.push("régie"))({});
      dispatch(salonRooms.ARR234, () => vu.push("minuteur"));
      expect(vu).toEqual(["régie", "minuteur"]);
      lent.fin();
      delete salonRooms.ARR234;
    },
  );

  it("seules les commandes de soirée d'un écran placé entrent dans la file", () => {
    expect(enFile("salon_pause")).toBe(true);
    expect(enFile("salon_submit_guess")).toBe(true);
    expect(enFile("salon_join_player")).toBe(false);
    expect(enFile("salon_reclaim_request")).toBe(false);
    expect(enFile("presence:hello")).toBe(false);
    expect(enFile("constructor")).toBe(false);
  });

  it("commande lente : notée dans le journal du salon", async () => {
    vi.useFakeTimers();
    salonRooms.LEN234 = { code: "LEN234" };
    salonJournal.queue.length = 0;
    const fin = branche(
      { salonCode: "LEN234" },
      "salon_qr_big",
      () => new Promise(() => {}),
    )({});
    await vi.advanceTimersByTimeAsync(LENTE_MS);
    await fin;
    expect(salonJournal.queue.map((e) => [e.type, e.data])).toEqual([
      ["lente", { handler: "salon_qr_big" }],
    ]);
    delete salonRooms.LEN234;
  });
});
