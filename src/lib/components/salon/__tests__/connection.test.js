import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { createServer } from "http";
import { Server } from "socket.io";
import { io as ioClient } from "socket.io-client";
import { watchConnection } from "../connection.js";

function fauxSocket() {
  const h = {};
  return { on: (e, f) => (h[e] = f), h };
}

afterEach(() => vi.useRealTimers());

describe("perte de connexion d'un écran", () => {
  it("signalée après le délai, effacée au retour", () => {
    vi.useFakeTimers();
    const s = fauxSocket();
    const etats = [];
    watchConnection(s, (v) => etats.push(v), 3000, null);
    s.h.disconnect("transport close");
    vi.advanceTimersByTime(2999);
    expect(etats).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(etats).toEqual([true]);
    s.h.connect();
    expect(etats).toEqual([true, false]);
  });

  it("micro-coupure : rien ne s'affiche", () => {
    vi.useFakeTimers();
    const s = fauxSocket();
    const etats = [];
    watchConnection(s, (v) => etats.push(v), 3000, null);
    s.h.disconnect("ping timeout");
    vi.advanceTimersByTime(1000);
    s.h.connect();
    vi.advanceTimersByTime(5000);
    expect(etats).toEqual([false]);
  });

  it("déconnexion voulue (quitter la soirée) : jamais signalée", () => {
    vi.useFakeTimers();
    const s = fauxSocket();
    const etats = [];
    watchConnection(s, (v) => etats.push(v), 3000, null);
    s.h.disconnect("io client disconnect");
    vi.advanceTimersByTime(10_000);
    expect(etats).toEqual([]);
  });
});

describe("réseau coupé annoncé par le navigateur", () => {
  it("signalé sans attendre que le serveur ne réponde plus", () => {
    vi.useFakeTimers();
    const s = { ...fauxSocket(), connected: true };
    const ecoute = {};
    const win = {
      addEventListener: (e, f) => (ecoute[e] = f),
      removeEventListener: (e) => delete ecoute[e],
    };
    const etats = [];
    const stop = watchConnection(s, (v) => etats.push(v), 3000, win);
    ecoute.offline();
    vi.advanceTimersByTime(3000);
    expect(etats).toEqual([true]);
    ecoute.online();
    expect(etats).toEqual([true, false]);
    stop();
    expect(ecoute).toEqual({});
  });
});

// Vrai serveur et vrai client : connect() seul ne fait rien pendant l'attente
// de la prochaine tentative de reconnexion
describe("reconnexion immédiate au retour du réseau ou de l'écran", () => {
  let http, server, client;
  const ecoute = {};
  const doc = {
    visibilityState: "visible",
    addEventListener: (e, f) => (ecoute[e] = f),
    removeEventListener: (e) => delete ecoute[e],
  };
  const win = { ...doc, document: doc };
  const attend = (cond) =>
    vi.waitFor(() => expect(cond()).toBe(true), { timeout: 1500 });

  beforeEach(async () => {
    http = createServer();
    server = new Server(http);
    await new Promise((r) => http.listen(0, r));
    // Attente de reconnexion longue : seule notre relance peut la raccourcir
    client = ioClient(`http://localhost:${http.address().port}`, {
      transports: ["websocket"],
      reconnectionDelay: 60_000,
      reconnectionDelayMax: 60_000,
      randomizationFactor: 0,
    });
    await attend(() => client.connected);
    watchConnection(client, () => {}, 3000, win);
  });
  afterEach(async () => {
    client.disconnect();
    await new Promise((r) => server.close(r));
  });

  const coupe = async () => {
    for (const s of server.sockets.sockets.values()) s.conn.close();
    await attend(() => !client.connected);
  };

  it("réseau revenu : reconnecté sans attendre", async () => {
    await coupe();
    ecoute.online();
    await attend(() => client.connected);
  });

  it("écran rallumé : reconnecté sans attendre", async () => {
    await coupe();
    doc.visibilityState = "hidden";
    ecoute.visibilitychange();
    expect(client.connected).toBe(false);
    doc.visibilityState = "visible";
    ecoute.visibilitychange();
    await attend(() => client.connected);
  });

  it("page ressortie du cache arrière : reconnectée et rejointe", async () => {
    const connexions = vi.fn();
    client.on("connect", connexions);
    const avant = client.id;
    ecoute.pageshow({ persisted: false });
    await new Promise((r) => setTimeout(r, 100));
    expect(connexions).not.toHaveBeenCalled();
    // Le client se croit encore connecté : on repart quand même de zéro
    expect(client.connected).toBe(true);
    ecoute.pageshow({ persisted: true });
    await attend(() => connexions.mock.calls.length === 1);
    expect(client.connected).toBe(true);
    expect(client.id).not.toBe(avant);
  });

  it("cache arrière avec serveur injoignable : coupure signalée", async () => {
    const etats = [];
    watchConnection(client, (v) => etats.push(v), 50, win);
    await new Promise((r) => server.close(r));
    for (const s of server.sockets.sockets.values()) s.disconnect(true);
    ecoute.pageshow({ persisted: true });
    await vi.waitFor(() => expect(etats).toEqual([true]), { timeout: 1500 });
    expect(client.active).toBe(true);
  });

  it("après un départ voulu, jamais de reconnexion", async () => {
    await coupe();
    client.disconnect();
    ecoute.online();
    ecoute.visibilitychange();
    ecoute.pageshow({ persisted: true });
    await new Promise((r) => setTimeout(r, 300));
    expect(client.connected).toBe(false);
  });
});

describe("écran tenu allumé pendant la soirée", () => {
  const monte = () => {
    const ecoute = {};
    const verrous = [];
    const doc = {
      visibilityState: "visible",
      addEventListener: (e, f) => (ecoute[e] = f),
      removeEventListener: (e) => delete ecoute[e],
    };
    const navigator = {
      wakeLock: {
        request: vi.fn(async () => {
          const l = { libre: false };
          l.addEventListener = (e, f) => (l.perdu = f);
          l.release = async () => (l.libre = true);
          verrous.push(l);
          return l;
        }),
      },
    };
    const win = { ...doc, document: doc, navigator };
    const s = { ...fauxSocket(), active: true, connected: true };
    s.disconnect = () => s;
    s.connect = () => s;
    const stop = watchConnection(s, () => {}, 3000, win);
    return { s, ecoute, verrous, doc, navigator, stop };
  };
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it("verrou pris à l'arrivée, libéré en quittant la page", async () => {
    const { verrous, stop } = monte();
    await tick();
    expect(verrous).toHaveLength(1);
    stop();
    expect(verrous[0].libre).toBe(true);
  });

  it("repris quand l'écran revient au premier plan", async () => {
    const { verrous, navigator, doc, ecoute } = monte();
    await tick();
    // Onglet caché : le navigateur lâche le verrou
    verrous[0].perdu();
    doc.visibilityState = "visible";
    ecoute.visibilitychange();
    await tick();
    expect(navigator.wakeLock.request).toHaveBeenCalledTimes(2);
  });

  it("libéré quand on quitte la soirée", async () => {
    const { s, verrous } = monte();
    await tick();
    s.active = false;
    s.h.disconnect("io client disconnect");
    expect(verrous[0].libre).toBe(true);
  });
});
