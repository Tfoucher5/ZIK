import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { commandeEcran } from "../commande.js";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

// Socket de TV ou de régie : le premier envoi se perd et coupe la connexion
function socket() {
  const envois = [];
  const ecoutes = {};
  const s = {
    id: "a",
    connected: true,
    envois,
    emit: vi.fn(),
    on: (evt, fn) => (ecoutes[evt] ??= []).push(fn),
    once: (evt, fn) => {
      const une = (...a) => {
        ecoutes[evt] = ecoutes[evt].filter((f) => f !== une);
        fn(...a);
      };
      (ecoutes[evt] ??= []).push(une);
    },
    revient(evt, id = "b") {
      s.connected = true;
      s.id = id;
      for (const fn of [...(ecoutes[evt] ?? [])]) fn();
      vi.runAllTimers();
    },
    timeout: () => ({
      emit(evt, data, cb) {
        envois.push({ evt, data });
        if (envois.length > 1) return cb(null);
        s.connected = false;
        cb(new Error("timeout"));
      },
    }),
  };
  return s;
}

describe("commandes de la TV et de la régie (commandeEcran)", () => {
  it("régie : renvoyée au même cmdId après salon_control_joined, pas avant", () => {
    const ecran = { socket: socket(), round: 2, protocole: 2 };
    commandeEcran(ecran, "salon_control_joined")("salon_kick", {
      username: "Léa",
    });
    ecran.socket.revient("salon_joined");
    expect(ecran.socket.envois).toHaveLength(1);
    ecran.socket.revient("salon_control_joined");
    const [a, b] = ecran.socket.envois;
    expect(b).toEqual(a);
    expect(a.data).toMatchObject({ username: "Léa" });
    expect(a.data.cmdId).toMatch(/^[\w-]{8,64}$/);
  });

  it("TV : sans payload, part avec un cmdId et revient sur salon_host_joined", () => {
    const ecran = { socket: socket(), round: 0, protocole: 2 };
    commandeEcran(ecran, "salon_host_joined")("salon_start");
    ecran.socket.revient("salon_host_joined");
    expect(ecran.socket.envois.map((e) => Object.keys(e.data))).toEqual([
      ["cmdId"],
      ["cmdId"],
    ]);
  });

  it.each([
    "salon_next_round",
    "salon_reveal",
    "salon_video_failed",
    "salon_pause",
    "salon_resume",
    "salon_end_game",
    "salon_restart",
    "salon_report_video",
  ])("%s : manche changée pendant la coupure, rien au retour", (evt) => {
    const ecran = { socket: socket(), round: 3, protocole: 2 };
    commandeEcran(ecran, "salon_control_joined")(evt, {});
    ecran.round = 4;
    ecran.socket.revient("salon_control_joined");
    expect(ecran.socket.envois).toHaveLength(1);
  });

  it.each(["salon_update_settings", "salon_report_video", "salon_kick"])(
    "%s : renvoyé même si la manche a changé",
    (evt) => {
      const ecran = { socket: socket(), round: 3, protocole: 2 };
      commandeEcran(ecran, "salon_control_joined")(evt, { round: 3 });
      ecran.round = 4;
      ecran.socket.revient("salon_control_joined");
      expect(ecran.socket.envois).toHaveLength(2);
    },
  );

  it.each(["salon_volume", "salon_music_ready", "salon_buzz_judge"])(
    "%s : envoi simple, sans cmdId ni attente d'accusé",
    (evt) => {
      const ecran = { socket: socket(), round: 1, protocole: 2 };
      commandeEcran(ecran, "salon_control_joined")(evt, { volume: 40 });
      expect(ecran.socket.emit).toHaveBeenCalledWith(evt, { volume: 40 });
      expect(ecran.socket.envois).toHaveLength(0);
    },
  );

  it("pas encore connecté : rien ne part, rien ne casse", () => {
    const ecran = { socket: null, round: 0, protocole: 2 };
    expect(() =>
      commandeEcran(ecran, "salon_host_joined")("salon_pause"),
    ).not.toThrow();
  });
});
