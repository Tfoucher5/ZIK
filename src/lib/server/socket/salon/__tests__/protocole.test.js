import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { disarm } from "../alarms.js";

vi.mock("../snapshot.js", () => ({
  saveSnapshot: async () => {},
  dropSnapshot: async () => {},
}));
vi.mock("../persist.js", () => ({
  recordSalonGameEnd: () => {},
  recordSalonGameStart: () => {},
  recordSalonPlayers: () => {},
}));
vi.mock("../../../config.js", () => ({
  supabase: {},
  getAdminClient: () => ({}),
}));
vi.mock("../rounds.js", () => ({
  startNextRound: () => {},
  finishGame: () => {},
  skipTrack: () => {},
  checkEveryoneDone: () => {},
  endRound: () => {},
}));

const { salonRooms } = await import("../../../state.js");
const { armNext } = await import("../timers.js");
const { registerSalon } = await import("../index.js");
const { PROTOCOL } = await import("../../../../shared/protocol/salon.js");
const { CODE, CLE, makeIo, makeSocket, salonDeTest } =
  await import("./salonHarness.js");

const game = () => salonRooms[CODE].game;
let h;

beforeEach(() => {
  vi.useFakeTimers();
  salonDeTest();
  h = makeIo();
  registerSalon(h.io);
});
afterEach(() => {
  disarm(game(), "break");
  clearTimeout(salonRooms[CODE]._cleanupTimer);
  delete salonRooms[CODE];
  vi.useRealTimers();
});

let n = 0;
const arrivee = async (evt, payload, joined) => {
  const s = makeSocket(`s${n++}`, h.rooms);
  let recu = null;
  s.emit = (event, p) => event === joined && (recu = p);
  h.connecte(s);
  await s.handlers[evt](payload);
  return recu;
};
const versions = async () =>
  [
    await arrivee(
      "salon_join_host",
      { code: CODE, key: CLE },
      "salon_host_joined",
    ),
    await arrivee(
      "salon_join_control",
      { code: CODE, key: CLE },
      "salon_control_joined",
    ),
  ].map((d) => ({ protocol: d.protocol, calm: d.calm }));

const tous = (calm) => Array(2).fill({ protocol: PROTOCOL, calm });

describe("numéro de protocole à l'arrivée des écrans", () => {
  it("accueil sans décompte : soirée calme", async () => {
    expect(await versions()).toEqual(tous(true));
  });

  it("décompte de début de partie (la phase reste lobby) : pas calme", async () => {
    armNext(CODE, h.io, 5, "start");
    expect(game().phase).toBe("lobby");
    expect(await versions()).toEqual(tous(false));
  });

  it("lancement sans décompte, recherche du titre ou panne vidéo : pas calme", async () => {
    for (const flag of ["_resolving", "videoOutage"]) {
      game()[flag] = true;
      expect(await versions()).toEqual(tous(false));
      game()[flag] = false;
    }
  });

  it("podium de la soirée à l'écran : pas calme", async () => {
    salonRooms[CODE].finale = true;
    expect(await versions()).toEqual(tous(false));
  });

  it("titre, révélation ou fin de partie : jamais calme", async () => {
    for (const phase of ["round", "summary", "gameover"]) {
      game().phase = phase;
      expect(await versions()).toEqual(tous(false));
    }
  });

  it("les téléphones : le protocole pour le renvoi, jamais de quoi se recharger", async () => {
    const d = await arrivee(
      "salon_join_player",
      { code: CODE, username: "Lou" },
      "salon_joined",
    );
    const retour = await arrivee(
      "salon_join_player",
      { code: CODE, username: "Lou", token: d.token },
      "salon_joined",
    );
    expect(retour.reconnecting).toBe(true);
    for (const v of [d, retour]) {
      expect(v.protocol).toBe(PROTOCOL);
      expect(v).not.toHaveProperty("calm");
    }
  });
});
