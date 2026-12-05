import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

const reloadIfStale = vi.hoisted(() => vi.fn(async () => false));
vi.mock("../relance/perime.js", () => ({ reloadIfStale }));

const { listenRegie } = await import("../regie/regieEvents.js");
const { listenHost } = await import("../host/hostEvents.js");

function fauxSocket() {
  const ecoute = {};
  return {
    on: (ev, fn) => (ecoute[ev] ??= []).push(fn),
    emit() {},
    recoit: (ev, d) => (ecoute[ev] ?? []).forEach((fn) => fn(d)),
  };
}

const base = {
  pro: false,
  settings: { playlistIds: [], answerMode: "free", maxRounds: 10 },
  players: [],
  phase: "lobby",
  protocol: 99,
  calm: true,
};

const ECRANS = [
  {
    nom: "TV",
    rejoint: "salon_host_joined",
    ecoute: (s) => listenHost(s, s.socket),
    etat: () => ({
      mergeRoster() {},
      applyVolume() {},
      chat: { update() {} },
      players: [],
      settings: {},
    }),
  },
  {
    nom: "régie",
    rejoint: "salon_control_joined",
    ecoute: (s) => listenRegie(s, s.socket),
    etat: () => ({
      mergeRoster() {},
      applyScores() {},
      chat: { update() {} },
      offre: { onJoined() {} },
      players: [],
      history: [],
    }),
  },
];

describe.each(ECRANS)(
  "écran resté sur une ancienne version : $nom",
  ({ rejoint, ecoute, etat }) => {
    let e;
    beforeEach(() => {
      reloadIfStale.mockClear();
      vi.stubGlobal("localStorage", { getItem: () => null, setItem() {} });
      e = etat();
      e.code = "ABC123";
      e.socket = fauxSocket();
      ecoute(e);
    });
    afterEach(() => vi.unstubAllGlobals());

    it("l'arrivée passe la version du serveur et le code à la vérification", () => {
      const data = { ...base };
      e.socket.recoit(rejoint, data);
      expect(reloadIfStale).toHaveBeenCalledTimes(1);
      expect(reloadIfStale).toHaveBeenCalledWith(data, e.socket, {
        code: "ABC123",
      });
    });
  },
);
