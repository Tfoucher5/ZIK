import { describe, it, expect } from "vitest";
import {
  ATTENTE_MS,
  ESSAIS,
  envoyer,
  memeManche,
  nouveauCmdId,
} from "../commande.js";

// Socket factice : `reponses[i]` est l'issue du i-ème envoi (true : accusé)
// `avant(s, n)` : ce qui arrive au réseau pendant le n-ième envoi
function socket(reponses, avant = () => {}) {
  const envois = [];
  const ecoutes = {};
  const s = {
    envois,
    id: "a",
    connected: true,
    once: (evt, fn) => (ecoutes[evt] = fn),
    recoit: (evt) => ecoutes[evt]?.(),
    timeout(ms) {
      return {
        emit(evt, data, cb) {
          envois.push({ ms, evt, data });
          avant(s, envois.length);
          const ok = reponses[envois.length - 1];
          cb(ok ? null : new Error("timeout"), ok ? { ok: true } : undefined);
        },
      };
    },
  };
  return s;
}

const CMD_ID = /^[\w-]{8,64}$/;

describe("commande de soirée avec renvoi (commande.js)", () => {
  it("accusé reçu : un seul envoi, avec un cmdId que le serveur accepte", () => {
    const s = socket([true]);
    envoyer(s, "salon_submit_guess", { guess: "daft" });
    expect(s.envois).toHaveLength(1);
    expect(s.envois[0]).toMatchObject({
      ms: ATTENTE_MS,
      evt: "salon_submit_guess",
      data: { guess: "daft" },
    });
    expect(s.envois[0].data.cmdId).toMatch(CMD_ID);
  });

  it("accusé perdu : renvoyée avec le même cmdId jusqu'à ESSAIS envois", () => {
    const s = socket([]);
    envoyer(s, "salon_buzz", {});
    expect(s.envois).toHaveLength(ESSAIS);
    expect(new Set(s.envois.map((e) => e.data.cmdId)).size).toBe(1);
  });

  it("s'arrête dès qu'un accusé arrive", () => {
    const s = socket([false, true, false]);
    envoyer(s, "salon_buzz", {});
    expect(s.envois).toHaveLength(2);
  });

  it("encore() faux : pas de renvoi", () => {
    const s = socket([]);
    envoyer(s, "salon_buzz", {}, { tient: () => false });
    expect(s.envois).toHaveLength(1);
  });

  it("le payload de l'appelant n'est pas modifié", () => {
    const p = { guess: "x" };
    envoyer(socket([true]), "salon_submit_guess", p);
    expect(p).toEqual({ guess: "x" });
  });

  it("cmdId valable même sans crypto.randomUUID (page en http)", () => {
    expect(nouveauCmdId(undefined)).toMatch(CMD_ID);
    expect(nouveauCmdId({})).toMatch(CMD_ID);
    expect(nouveauCmdId({})).not.toBe(nouveauCmdId({}));
    expect(nouveauCmdId()).toMatch(CMD_ID);
  });
});

describe("coupure pendant l'attente de l'accusé", () => {
  it("coupé : attend que le téléphone ait repris sa place, sans brûler d'essai", () => {
    const s = socket([], (s, n) => n === 1 && (s.connected = false));
    envoyer(s, "salon_buzz", {});
    expect(s.envois).toHaveLength(1);
    s.connected = true;
    s.id = "b";
    s.recoit("salon_joined");
    expect(s.envois).toHaveLength(1 + ESSAIS);
  });

  it("revenu avant le délai (autre socket) : renvoi sans brûler d'essai", () => {
    const s = socket([], (s, n) => n === 1 && (s.id = "b"));
    envoyer(s, "salon_buzz", {});
    expect(s.envois).toHaveLength(1 + ESSAIS);
  });

  it("parti hors ligne : envoi suivant sans compter, puis essais normaux", () => {
    const s = socket([], (s, n) => {
      if (n === 1) s.connected = false;
    });
    s.connected = false;
    envoyer(s, "salon_buzz", {});
    s.connected = true;
    s.recoit("salon_joined");
    expect(s.envois).toHaveLength(1 + ESSAIS);
  });

  it("manche changée pendant la coupure : rien au retour", () => {
    let tient = true;
    const s = socket([], (s, n) => n === 1 && (s.connected = false));
    envoyer(s, "salon_buzz", {}, { tient: () => tient });
    tient = false;
    s.connected = true;
    s.recoit("salon_joined");
    expect(s.envois).toHaveLength(1);
  });

  it("attente et place réglables (régie)", () => {
    const s = socket([], (s, n) => n === 1 && (s.connected = false));
    envoyer(
      s,
      "salon_pause",
      {},
      { attente: 50, place: "salon_control_joined" },
    );
    expect(s.envois[0].ms).toBe(50);
    s.connected = true;
    s.recoit("salon_joined");
    expect(s.envois).toHaveLength(1);
    s.recoit("salon_control_joined");
    expect(s.envois).toHaveLength(1 + ESSAIS);
  });
});

describe("memeManche", () => {
  it("vrai tant que la manche est la même et ok() vrai", () => {
    const p = { round: 3, fini: false };
    const encore = memeManche(p, () => !p.fini);
    expect(encore()).toBe(true);
    p.fini = true;
    expect(encore()).toBe(false);
    p.fini = false;
    p.round = 4;
    expect(encore()).toBe(false);
  });
});
