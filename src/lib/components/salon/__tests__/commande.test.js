import { describe, it, expect, vi, afterEach } from "vitest";
import {
  AGE_MAX_MS,
  ATTENTE_MS,
  ECART_MS,
  envoyer,
  memeManche,
  nouveauCmdId,
} from "../commande.js";

afterEach(() => vi.useRealTimers());

// Socket factice. `reponses[i]` : issue du i-ème envoi (true : accusé) ;
// `avant(s, n)` : ce qui arrive au réseau pendant le n-ième envoi ;
// `heure.t` avance de `attente` à chaque délai dépassé
function socket(reponses, avant = () => {}) {
  const envois = [];
  const ecoutes = {};
  const uneFois = {};
  const heure = { t: 0 };
  const s = {
    envois,
    heure,
    now: () => heure.t,
    id: "a",
    connected: true,
    on: (evt, fn) => (ecoutes[evt] ??= []).push(fn),
    once: (evt, fn) => (uneFois[evt] ??= []).push(fn),
    attentes: (evt) => uneFois[evt]?.length ?? 0,
    // Retour dans la soirée : nouveau socket placé
    revient(id = "b", evt = "salon_joined") {
      s.connected = true;
      s.id = id;
      for (const fn of ecoutes[evt] ?? []) fn();
      for (const fn of uneFois[evt]?.splice(0) ?? []) fn();
    },
    timeout(ms) {
      return {
        emit(evt, data, cb) {
          envois.push({ ms, evt, data, id: s.connected ? s.id : null });
          avant(s, envois.length);
          const ok = reponses[envois.length - 1];
          if (!ok) heure.t += ms;
          cb(ok ? null : new Error("timeout"));
        },
      };
    },
  };
  return s;
}
const envoie = (s, evt, p, opts = {}) =>
  envoyer(s, evt, p, { now: s.now, protocole: 2, ...opts });
const CMD_ID = /^[\w-]{8,64}$/;
const ESSAIS_MAX = Math.ceil(AGE_MAX_MS / ATTENTE_MS);

describe("commande de soirée avec renvoi (commande.js)", () => {
  it("accusé reçu : un seul envoi, avec un cmdId que le serveur accepte", () => {
    const s = socket([true]);
    envoie(s, "salon_submit_guess", { guess: "daft" });
    expect(s.envois).toHaveLength(1);
    expect(s.envois[0]).toMatchObject({
      ms: ATTENTE_MS,
      evt: "salon_submit_guess",
      data: { guess: "daft" },
    });
    expect(s.envois[0].data.cmdId).toMatch(CMD_ID);
  });

  it("accusé perdu : renvoyée avec le même cmdId tant que le geste a moins de AGE_MAX_MS", () => {
    const s = socket([]);
    envoie(s, "salon_submit_guess", { guess: "x" });
    expect(s.envois).toHaveLength(ESSAIS_MAX);
    expect(new Set(s.envois.map((e) => e.data.cmdId)).size).toBe(1);
  });

  it("s'arrête dès qu'un accusé arrive", () => {
    const s = socket([false, true, false]);
    envoie(s, "salon_submit_guess", { guess: "x" });
    expect(s.envois).toHaveLength(2);
  });

  it("tient() faux : pas de renvoi", () => {
    const s = socket([]);
    envoie(s, "salon_submit_guess", { guess: "x" }, { tient: () => false });
    expect(s.envois).toHaveLength(1);
  });

  it("un seul écouteur de place par socket, quel que soit le nombre de réponses", () => {
    const s = socket([true, true, true]);
    const on = vi.spyOn(s, "on");
    for (const guess of ["a", "b", "c"])
      envoie(s, "salon_submit_guess", { guess });
    expect(on).toHaveBeenCalledTimes(1);
  });

  it("le payload de l'appelant n'est pas modifié", () => {
    const p = { guess: "x" };
    envoie(socket([true]), "salon_submit_guess", p);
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
  it("coupé : rien ne repart avant la place retrouvée, puis renvoi sur le socket placé", () => {
    vi.useFakeTimers();
    const s = socket([false, true], (s, n) => n === 1 && (s.connected = false));
    envoie(s, "salon_submit_guess", { guess: "x" });
    expect(s.envois).toHaveLength(1);
    s.revient("b");
    vi.runAllTimers();
    expect(s.envois).toHaveLength(2);
    expect(s.envois[1].id).toBe("b");
    expect(s.envois[1].data.cmdId).toBe(s.envois[0].data.cmdId);
  });

  it("revenu et placé : un nouvel accusé perdu renvoie aussitôt, sans attendre de place", () => {
    vi.useFakeTimers();
    const s = socket(
      [false, false, true],
      (s, n) => n === 1 && (s.connected = false),
    );
    envoie(s, "salon_submit_guess", { guess: "x" });
    s.revient("b");
    vi.runAllTimers();
    expect(s.envois).toHaveLength(3);
    expect(s.attentes("salon_joined")).toBe(0);
  });

  it("reconnecté mais pas encore placé : on attend la place, sans renvoyer", () => {
    vi.useFakeTimers();
    const s = socket([false, true], (s, n) => n === 1 && (s.id = "b"));
    envoie(s, "salon_submit_guess", { guess: "x" });
    expect(s.envois).toHaveLength(1);
    expect(s.attentes("salon_joined")).toBe(1);
    s.revient("b");
    vi.runAllTimers();
    expect(s.envois).toHaveLength(2);
  });

  it("plusieurs réponses tapées pendant la coupure : renvoyées dans l'ordre, espacées de ECART_MS", () => {
    vi.useFakeTimers();
    const s = socket([false, false, false, true, true, true]);
    s.connected = false;
    s.id = undefined;
    for (const guess of ["a", "b", "c"])
      envoie(s, "salon_submit_guess", { guess });
    s.revient("b");
    vi.advanceTimersByTime(0);
    expect(s.envois.map((e) => e.data.guess)).toEqual(["a", "b", "c", "a"]);
    vi.advanceTimersByTime(ECART_MS);
    expect(s.envois.at(-1).data.guess).toBe("b");
    vi.advanceTimersByTime(ECART_MS);
    expect(s.envois.at(-1).data.guess).toBe("c");
    expect(s.envois).toHaveLength(6);
  });

  it("geste trop vieux au retour : rien ne part", () => {
    vi.useFakeTimers();
    const s = socket([], (s, n) => n === 1 && (s.connected = false));
    envoie(s, "salon_submit_guess", { guess: "x" });
    s.heure.t = AGE_MAX_MS;
    s.revient("b");
    vi.runAllTimers();
    expect(s.envois).toHaveLength(1);
  });

  it("réponse périmée au retour : ne retarde pas les suivantes", () => {
    vi.useFakeTimers();
    let tient = true;
    const s = socket([false, false, true]);
    s.connected = false;
    s.id = undefined;
    envoie(
      s,
      "salon_submit_guess",
      { guess: "vieille" },
      { tient: () => tient },
    );
    envoie(s, "salon_submit_guess", { guess: "fraiche" });
    tient = false;
    s.revient("b");
    vi.advanceTimersByTime(0);
    expect(s.envois.map((e) => e.data.guess)).toEqual([
      "vieille",
      "fraiche",
      "fraiche",
    ]);
  });

  it("manche changée pendant la coupure : rien au retour", () => {
    vi.useFakeTimers();
    let tient = true;
    const s = socket([], (s, n) => n === 1 && (s.connected = false));
    envoie(s, "salon_submit_guess", { guess: "x" }, { tient: () => tient });
    tient = false;
    s.revient("b");
    vi.runAllTimers();
    expect(s.envois).toHaveLength(1);
  });

  it("place réglable (régie) : seul cet événement relance", () => {
    vi.useFakeTimers();
    const s = socket([false, true], (s, n) => n === 1 && (s.connected = false));
    envoie(
      s,
      "salon_pause",
      {},
      { attente: 50, place: "salon_control_joined" },
    );
    expect(s.envois[0].ms).toBe(50);
    s.revient("b", "salon_joined");
    vi.runAllTimers();
    expect(s.envois).toHaveLength(1);
    s.revient("b", "salon_control_joined");
    vi.runAllTimers();
    expect(s.envois).toHaveLength(2);
  });
});

describe("memeManche", () => {
  it("vrai tant que la manche est la même et ok() vrai", () => {
    const p = { round: 3, fini: false };
    const tient = memeManche(p, () => !p.fini);
    expect(tient()).toBe(true);
    p.fini = true;
    expect(tient()).toBe(false);
    p.fini = false;
    p.round = 4;
    expect(tient()).toBe(false);
  });
});
