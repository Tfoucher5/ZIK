import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("../../../client/salonClient.js", () => ({
  forgetSalon: () => {},
  takeSalonKeyFromUrl: () => null,
  patchSalonPlaylists: async () => {},
}));
vi.mock("socket.io-client", () => ({ io: () => ({}) }));

const { listenHost } = await import("../host/hostEvents.js");
const { SalonHost } = await import("../host/salonHost.svelte.js");
const { listenRegie } = await import("../regie/regieEvents.js");
const { SalonRegie } = await import("../regie/salonRegie.svelte.js");
const { PROTOCOL } = await import("../../../shared/protocol/salon.js");

// Socket d'écran : le premier envoi avec accusé se perd et coupe la connexion,
// les suivants sont accusés. `arrive(evt, data)` : message du serveur
function fauxSocket() {
  const ecoutes = {};
  const envois = [];
  const s = {
    id: "a",
    connected: true,
    envois,
    emit: vi.fn(),
    on: (evt, fn) => (ecoutes[evt] ??= []).push(fn),
    once(evt, fn) {
      const une = (...a) => {
        ecoutes[evt] = ecoutes[evt].filter((f) => f !== une);
        fn(...a);
      };
      s.on(evt, une);
    },
    onAny() {},
    arrive(evt, data = {}) {
      s.connected = true;
      s.id = "b";
      for (const fn of [...(ecoutes[evt] ?? [])]) fn(data);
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
const vue = (extra = {}) => ({
  phase: "round",
  currentRound: 3,
  settings: {},
  players: [],
  protocol: PROTOCOL,
  ...extra,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("localStorage", { setItem: () => {}, getItem: () => null });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function tv(arrivee = vue()) {
  const h = new SalonHost(null);
  h.socket = fauxSocket();
  listenHost(h, h.socket);
  h.socket.arrive("salon_host_joined", arrivee);
  return h;
}
function regie(arrivee = vue()) {
  const r = new SalonRegie(null);
  r.socket = fauxSocket();
  listenRegie(r, r.socket);
  r.socket.arrive("salon_control_joined", arrivee);
  return r;
}

describe("TV : commandes renvoyées face à un serveur qui l'annonce", () => {
  it.each([
    ["startGame", "salon_start"],
    ["restartGame", "salon_restart"],
    ["nextRound", "salon_next_round"],
    ["togglePause", "salon_pause"],
  ])("%s : renvoyée après salon_host_joined, pas avant", (geste, evt) => {
    const h = tv();
    h[geste]();
    h.socket.arrive("salon_joined");
    h.socket.arrive("salon_control_joined");
    expect(h.socket.envois).toHaveLength(1);
    h.socket.arrive("salon_host_joined", vue());
    const [a, b] = h.socket.envois;
    expect(a.evt).toBe(evt);
    expect(a.data.cmdId).toMatch(/^[\w-]{8,64}$/);
    expect(b).toEqual(a);
  });

  it.each(["nextRound", "togglePause"])(
    "%s : manche changée pendant la coupure, rien au retour",
    (geste) => {
      const h = tv();
      h[geste]();
      h.socket.arrive("salon_host_joined", vue({ currentRound: 4 }));
      expect(h.socket.envois).toHaveLength(1);
    },
  );

  it("serveur d'avant (protocole 1 ou absent) : un seul envoi, sans cmdId", () => {
    for (const protocol of [1, undefined]) {
      const h = tv(vue({ protocol }));
      h.startGame();
      h.setQrBig(true);
      expect(h.socket.envois).toHaveLength(0);
      expect(h.socket.emit).toHaveBeenCalledWith("salon_start", {});
      expect(h.socket.emit).toHaveBeenCalledWith("salon_qr_big", { on: true });
    }
  });
});

describe("régie : commandes renvoyées face à un serveur qui l'annonce", () => {
  it("exclusion confirmée : renvoyée après salon_control_joined, pas avant", () => {
    const r = regie();
    r.kick("Léa");
    r.kick("Léa");
    r.socket.arrive("salon_joined");
    r.socket.arrive("salon_host_joined");
    expect(r.socket.envois).toHaveLength(1);
    r.socket.arrive("salon_control_joined", vue());
    const [a, b] = r.socket.envois;
    expect(a.evt).toBe("salon_kick");
    expect(a.data).toMatchObject({ username: "Léa" });
    expect(b).toEqual(a);
  });

  it("réglage : renvoyé même si la manche a changé", () => {
    const r = regie(vue({ phase: "lobby" }));
    r.setSetting({ rounds: 20 });
    r.socket.arrive("salon_control_joined", vue({ currentRound: 5 }));
    expect(r.socket.envois.map((e) => e.evt)).toEqual([
      "salon_update_settings",
      "salon_update_settings",
    ]);
  });

  it("volume et arrivée : envoi simple, sans cmdId", () => {
    const r = regie(vue({ pro: true }));
    r.setVolume(40);
    expect(r.socket.emit).toHaveBeenCalledWith("salon_volume", { volume: 40 });
    expect(r.socket.envois).toHaveLength(0);
  });

  it("serveur d'avant : un seul envoi, sans cmdId", () => {
    const r = regie(vue({ protocol: 1, phase: "lobby" }));
    r.setSetting({ rounds: 20 });
    expect(r.socket.emit).toHaveBeenCalledWith("salon_update_settings", {
      rounds: 20,
    });
    expect(r.socket.envois).toHaveLength(0);
  });
});
