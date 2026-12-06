import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("../snapshot.js", () => ({
  saveSnapshot: async () => {},
  dropSnapshot: async () => {},
  restoreSalon: async () => {},
  resumeAfterRestart: () => {},
}));
vi.mock("../../../services/music/trackIssues.js", () => ({
  reportTrackIssue: () => {},
}));
vi.mock("../../../config.js", () => {
  const db = new Proxy(function () {}, {
    get: (_, prop) =>
      prop === "then" ? (resolve) => resolve({ data: null, error: null }) : db,
    apply: () => db,
  });
  return { supabase: db, getAdminClient: () => db };
});

const { ouvreSalonPro, fermeSalonPro, manche } = await import("./salonPro.js");
const { salonRooms } = await import("../../../state.js");
const { CODE, CLE, makeSocket } = await import("./salonHarness.js");
const { safe } = await import("../../safe.js");
const { LENTE_MS } = await import("../actor.js");
const { cmdIdOf, PAR_EMETTEUR } = await import("../renvoi.js");
const { ROLES } = await import("../../../../shared/protocol/salon.js");
const { LEGIT } = await import("../../__tests__/legit.js");

// Renvoi sûr (salon/renvoi.js) sur le vrai salon Pro : la régie et la TV
// (« tv » ici), deux téléphones (Ana, Julie)
let h, sockets;
const ID = "c-81f2abcd";
const julie = () => salonRooms[CODE].players.Julie;
const envoie = (s, evt, payload) => {
  const ack = vi.fn();
  return s.handlers[evt](payload, ack).then(() => ack);
};

beforeEach(async () => {
  ({ h, sockets } = await ouvreSalonPro());
  julie().score = 10;
});
afterEach(() => {
  fermeSalonPro();
  vi.useRealTimers();
});

describe("commandes de soirée idempotentes (cmdId)", () => {
  it("la régie renvoie sa correction : comptée une fois, le même accusé", async () => {
    const p = { username: "Julie", delta: 5, cmdId: ID };
    const a1 = await envoie(sockets.admin, "salon_adjust_score", p);
    const a2 = await envoie(sockets.admin, "salon_adjust_score", p);
    expect(julie().score).toBe(15);
    expect(a1).toHaveBeenCalledWith({ ok: true });
    expect(a2.mock.calls).toEqual(a1.mock.calls);
    await envoie(sockets.admin, "salon_adjust_score", {
      ...p,
      cmdId: "c-autre-1234",
    });
    expect(julie().score).toBe(20);
  });

  it("même émetteur, même cmdId, autre commande : les deux comptent", async () => {
    manche(salonRooms[CODE].game);
    await envoie(sockets.admin, "salon_adjust_score", {
      username: "Julie",
      delta: 5,
      cmdId: ID,
    });
    await envoie(sockets.admin, "salon_pause", { cmdId: ID });
    expect(julie().score).toBe(15);
    expect(salonRooms[CODE].game.paused).toBe(true);
  });

  it("sans cmdId, comme avant : chaque envoi compte", async () => {
    const p = { username: "Julie", delta: 5 };
    await envoie(sockets.admin, "salon_adjust_score", p);
    await envoie(sockets.admin, "salon_adjust_score", p);
    expect(julie().score).toBe(20);
  });

  it("entrées hostiles : un téléphone qui réutilise le cmdId de la régie ne bloque rien", async () => {
    await envoie(sockets.player, "salon_adjust_score", {
      username: "Julie",
      delta: 5,
      cmdId: ID,
    });
    expect(julie().score).toBe(10);
    const a = await envoie(sockets.admin, "salon_adjust_score", {
      username: "Julie",
      delta: 5,
      cmdId: ID,
    });
    expect(julie().score).toBe(15);
    expect(a).toHaveBeenCalledWith({ ok: true });
  });

  it("entrées hostiles : même commande et même cmdId depuis un autre rôle, aucun accusé croisé", async () => {
    salonRooms[CODE].settings.answerMode = "multiple";
    manche(salonRooms[CODE].game);
    const p = { choiceIndex: 1, cmdId: ID };
    const regie = await envoie(sockets.admin, "salon_submit_choice", p);
    const tel = await envoie(sockets.player, "salon_submit_choice", p);
    expect(regie).toHaveBeenCalledWith(null);
    expect(tel).toHaveBeenCalledWith(1);
  });

  // Un écran qui se reconnecte (nouveau socket) garde sa mémoire
  const entre = async (id, evt, payload) => {
    const s = makeSocket(id, h.rooms);
    s.recus = [];
    s.emit = (event, p) => s.recus.push(event, p);
    h.io.sockets.sockets.set(id, s);
    h.connecte(s);
    await s.handlers[evt](payload, () => {});
    return s;
  };

  it("un joueur renvoie depuis le même téléphone ou après reconnexion : pas rejoué", async () => {
    const ana = () => salonRooms[CODE].players.Ana;
    const p = { team: 1, cmdId: ID };
    const a1 = await envoie(sockets.player, "salon_pick_team", p);
    expect(ana().team).toBe(1);
    ana().team = 2;
    const a2 = await envoie(sockets.player, "salon_pick_team", p);
    expect(ana().team).toBe(2);
    expect(a2.mock.calls).toEqual(a1.mock.calls);
    const recus = sockets.player.recus;
    const { token } = recus[recus.indexOf("salon_joined") + 1];
    const neuf = await entre("tel-neuf", "salon_join_player", {
      code: CODE,
      username: "Ana",
      token,
    });
    await envoie(neuf, "salon_pick_team", p);
    expect(ana().team).toBe(2);
  });

  it("correction partie de la TV, renvoyée par la régie : comptée une fois", async () => {
    const p = { username: "Julie", delta: 5, cmdId: ID };
    await envoie(sockets.admin, "salon_adjust_score", p);
    const regie = await entre("regie", "salon_join_control", {
      code: CODE,
      key: CLE,
    });
    await envoie(regie, "salon_adjust_score", p);
    expect(julie().score).toBe(15);
  });

  it("entrées hostiles : un joueur qui reprend le cmdId d'un autre ne bloque pas sa réponse", async () => {
    salonRooms[CODE].settings.answerMode = "multiple";
    manche(salonRooms[CODE].game);
    await envoie(sockets.player, "salon_submit_choice", {
      choiceIndex: 1,
      cmdId: ID,
    });
    await envoie(h.io.sockets.sockets.get("tel2"), "salon_submit_choice", {
      choiceIndex: 0,
      cmdId: ID,
    });
    expect(julie()._choiceIndex).toBe(0);
  });

  it("entrées hostiles : le flot d'un téléphone n'efface pas la mémoire de la régie", async () => {
    const p = { username: "Julie", delta: 5, cmdId: ID };
    await envoie(sockets.admin, "salon_adjust_score", p);
    for (let i = 0; i < PAR_EMETTEUR * 4; i++)
      await envoie(sockets.player, "salon_buzz", { cmdId: `buzz-${1000 + i}` });
    await envoie(sockets.admin, "salon_adjust_score", p);
    expect(julie().score).toBe(15);
  });

  it("mémoire bornée par émetteur : au-delà, la plus ancienne commande est oubliée", async () => {
    const p = (i) => ({
      username: "Julie",
      delta: 1,
      cmdId: `cmd-${1000 + i}`,
    });
    for (let i = 0; i <= PAR_EMETTEUR; i++)
      await envoie(sockets.admin, "salon_adjust_score", p(i));
    expect(julie().score).toBe(10 + PAR_EMETTEUR + 1);
    await envoie(sockets.admin, "salon_adjust_score", p(PAR_EMETTEUR));
    expect(julie().score).toBe(10 + PAR_EMETTEUR + 1);
    await envoie(sockets.admin, "salon_adjust_score", p(0));
    expect(julie().score).toBe(10 + PAR_EMETTEUR + 2);
  });

  it.each([ID, 42, "court"])(
    "un réglage avec cmdId %s est traité comme sans : le cmdId n'atteint pas le handler",
    async (cmdId) => {
      const salon = salonRooms[CODE];
      salon.pro = false;
      manche(salon.game);
      h.emissions.length = 0;
      await envoie(sockets.admin, "salon_update_settings", {
        buzzSound: false,
        cmdId,
      });
      expect(salon.settings.buzzSound).toBe(false);
      expect(salon.settings).not.toHaveProperty("cmdId");
      expect(h.emissions.map((e) => e.event)).toContain("salon_settings");
      expect(sockets.admin.recus).not.toContain("salon_pro_required");
    },
  );

  it("renvoi pendant une première commande dépassée (plus de LENTE_MS) : la vraie réponse, à sa fin", async () => {
    vi.useFakeTimers();
    salonRooms.LEN234 = { code: "LEN234" };
    let handler;
    const s = {
      salonCode: "LEN234",
      salonAdmin: "LEN234",
      on: (_, fn) => (handler = fn),
    };
    let n = 0;
    safe(s, "salon_report_video", {}, async (_, reply) => {
      n++;
      await new Promise((r) => setTimeout(r, LENTE_MS + 1000));
      reply({ ok: true, vu: n });
    });
    const a1 = vi.fn();
    const a2 = vi.fn();
    handler({ cmdId: ID }, a1);
    await vi.advanceTimersByTimeAsync(LENTE_MS);
    handler({ cmdId: ID }, a2);
    // Le renvoi n'attend pas dans la file : une autre commande passe
    const autre = vi.fn();
    safe({ ...s, on: (_, fn) => fn({}, () => {}) }, "salon_volume", {}, autre);
    await vi.advanceTimersByTimeAsync(10);
    expect(autre).toHaveBeenCalled();
    expect(a2).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1000);
    expect(n).toBe(1);
    expect(a1).toHaveBeenCalledWith({ ok: true, vu: 1 });
    expect(a2).toHaveBeenCalledWith({ ok: true, vu: 1 });
    delete salonRooms.LEN234;
  });

  // La TV et la régie envoient chaque commande avec un cmdId, même sans
  // données (commande.js) : aucune ne doit tomber en payload invalide
  it.each(Object.keys(ROLES).filter((n) => ROLES[n] === "admin"))(
    "%s : accepté avec un cmdId",
    async (evt) => {
      for (const p of LEGIT[evt] ?? [undefined]) {
        const ack = await envoie(sockets.admin, evt, { ...p, cmdId: ID });
        expect(ack).toHaveBeenCalledTimes(1);
        expect(ack.mock.calls[0][0]?.code).not.toBe("invalid_payload");
      }
    },
  );

  it("entrées hostiles : cmdId mal formé ignoré", () => {
    for (const p of [
      null,
      "texte",
      [ID],
      { cmdId: 12345678 },
      { cmdId: "court" },
      { cmdId: "x".repeat(65) },
      { cmdId: "a b c d e f g h" },
      { cmdId: { toString: () => ID } },
    ])
      expect(cmdIdOf(p), JSON.stringify(p)).toBe(null);
    expect(cmdIdOf({ cmdId: ID })).toBe(ID);
  });
});
