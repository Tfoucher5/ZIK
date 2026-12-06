import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { disarm } from "../alarms.js";

vi.mock("../snapshot.js", () => ({
  saveSnapshot: async () => {},
  dropSnapshot: async () => {},
  restoreSalon: async () => {},
  resumeAfterRestart: () => {},
}));
// Client Supabase factice : toute chaîne d'appels finit en { data: null }
const signale = vi.hoisted(() => vi.fn());
vi.mock("../../../services/music/trackIssues.js", () => ({
  reportTrackIssue: signale,
}));
vi.mock("../../../config.js", () => {
  const db = new Proxy(function () {}, {
    get: (_, prop) =>
      prop === "then" ? (resolve) => resolve({ data: null, error: null }) : db,
    apply: () => db,
  });
  return { supabase: db, getAdminClient: () => db };
});

const { salonRooms } = await import("../../../state.js");
const { registerSalon } = await import("../index.js");
const { addPlayer } = await import("../players.js");
const { ROLES } = await import("../../../../shared/protocol/salon.js");
const { LEGIT } = await import("../../__tests__/legit.js");
const { CODE, CLE, makeIo, makeSocket, salonDeTest } =
  await import("./salonHarness.js");

// Photo du salon : minuteurs et fonctions retirés, ensembles en listes
const photo = () =>
  JSON.stringify(salonRooms[CODE], (k, v) => {
    if (typeof v === "function") return undefined;
    if (v?.constructor?.name === "Timeout") return "minuteur";
    if (v instanceof Set) return [...v];
    if (v instanceof Map) return [...v];
    return v;
  });

let h, sockets, erreurs;

async function entre(id, evt, payload) {
  const s = makeSocket(id, h.rooms);
  s.recus = [];
  s.emit = (event, p) => s.recus.push(event, p);
  h.io.sockets.sockets.set(id, s);
  h.connecte(s);
  if (evt) await s.handlers[evt](payload, () => {});
  return s;
}

// Salon Pro avec équipes, deux téléphones (les payloads réels visent
// « Julie »), une demande de place en attente, une soirée déjà jouée, et un
// joueur nommé « undefined » : la TV n'a pas de pseudo et ne doit jamais
// jouer à sa place
beforeEach(async () => {
  vi.useFakeTimers();
  signale.mockClear();
  erreurs = vi.spyOn(console, "error").mockImplementation(() => {});
  salonDeTest();
  const salon = salonRooms[CODE];
  salon.pro = true;
  salon.nightGames = 1;
  salon.settings.teams = [0, 1, 2].map((id) => ({ id, name: `É${id}` }));
  h = makeIo();
  registerSalon(h.io);
  const tel = (id, username) =>
    entre(id, "salon_join_player", { code: CODE, username });
  sockets = {
    admin: await entre("tv", "salon_join_host", { code: CODE, key: CLE }),
    player: await tel("tel", "Ana"),
    public: await entre("inconnu"),
  };
  await tel("tel2", "Julie");
  addPlayer(salon, "undefined", "tv");
  salon._reclaims = { Julie: "autre" };
});
afterEach(() => {
  const g = salonRooms[CODE]?.game;
  clearInterval(g?.interval);
  if (g) disarm(g, "break");
  clearTimeout(salonRooms[CODE]?._cleanupTimer);
  delete salonRooms[CODE];
  erreurs.mockRestore();
  vi.useRealTimers();
});

const manche = (g, extra) =>
  Object.assign(g, {
    phase: "round",
    currentRound: 1,
    currentTrack: { id: "t1", artist: "Daft Punk", title: "One More Time" },
    currentVideo: { id: "dQw4w9WgXcQ", start: 0 },
    choices: ["a", "b", "c", "d"],
    correctChoiceIndex: 0,
    timerActive: true,
    timerValue: 20,
    startTime: Date.now(),
    ...extra,
  });

const PHASES = {
  accueil: () => {},
  entracte: (g, salon) => (salon.intermission = { until: null }),
  manche: (g) => manche(g),
  media: (g) => manche(g, { timerActive: false }),
  pause: (g) => manche(g, { paused: true }),
  buzzer: (g, salon) => {
    salon.settings.answerMode = "buzzer";
    manche(g);
  },
  buzz: (g, salon) => {
    salon.settings.answerMode = "buzzer";
    manche(g, { paused: true, buzzer: { username: "Julie", at: 1 } });
  },
  revelation: (g) => manche(g, { phase: "summary", timerActive: false }),
  fin: (g) => Object.assign(g, { phase: "gameover", currentRound: 10 }),
};

// Qui n'a pas le droit d'envoyer quoi
const INTERDITS = { admin: ["player", "public"], player: ["admin", "public"] };

const cas = Object.entries(ROLES)
  .filter(([, role]) => role !== "public")
  .flatMap(([cmd, role]) =>
    INTERDITS[role].map((intrus) => ({ cmd, role, intrus })),
  );

describe("chaque commande refusée au rôle qui n'y a pas droit", () => {
  it("chaque commande a des payloads réels à essayer", () => {
    expect(Object.keys(ROLES).filter((c) => !LEGIT[c])).toEqual([]);
  });

  for (const phase of Object.keys(PHASES))
    it.each(cas)(`${phase} : $cmd ($role) envoyé par $intrus`, async (c) => {
      const salon = salonRooms[CODE];
      PHASES[phase](salon.game, salon);
      // Effets des arrivées (classement regroupé…) passés avant la photo
      await vi.advanceTimersByTimeAsync(10_000);
      const intrus = sockets[c.intrus];
      intrus.recus.length = 0;
      const avant = photo();
      const emis = h.emissions.length;
      const acks = [];
      for (const payload of LEGIT[c.cmd])
        await intrus.handlers[c.cmd](payload, (r) => acks.push(r));
      await vi.advanceTimersByTimeAsync(10_000);
      expect(photo()).toBe(avant);
      expect(h.emissions.slice(emis)).toEqual([]);
      expect(intrus.recus).toEqual([]);
      expect(acks.filter((r) => r != null && r.ok !== false)).toEqual([]);
      expect(signale).not.toHaveBeenCalled();
      expect(erreurs).not.toHaveBeenCalled();
    });
});
