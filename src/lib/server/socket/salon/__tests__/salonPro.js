import { salonRooms } from "../../../state.js";
import { registerSalon } from "../index.js";
import { addPlayer } from "../players.js";
import { disarmAll } from "../alarms.js";
import { CODE, CLE, makeIo, makeSocket, salonDeTest } from "./salonHarness.js";

// Salon Pro joué commande par commande (roles.test.js, phases.test.js) :
// équipes, deux téléphones (les payloads réels visent « Julie »), une demande
// de place en attente, une soirée déjà jouée, et un joueur nommé « undefined »
// (la TV n'a pas de pseudo et ne doit jamais jouer à sa place)

// Photo du salon : minuteurs et fonctions retirés, ensembles en listes
export const photo = () =>
  JSON.stringify(salonRooms[CODE], (k, v) => {
    if (typeof v === "function") return undefined;
    if (v?.constructor?.name === "Timeout") return "minuteur";
    if (v instanceof Set) return [...v];
    if (v instanceof Map) return [...v];
    return v;
  });

export async function ouvreSalonPro() {
  const h = makeIo();
  const entre = async (id, evt, payload) => {
    const s = makeSocket(id, h.rooms);
    s.recus = [];
    s.emit = (event, p) => s.recus.push(event, p);
    h.io.sockets.sockets.set(id, s);
    h.connecte(s);
    if (evt) await s.handlers[evt](payload, () => {});
    return s;
  };
  salonDeTest();
  const salon = salonRooms[CODE];
  salon.pro = true;
  salon.nightGames = 1;
  salon.settings.teams = [0, 1, 2].map((id) => ({ id, name: `É${id}` }));
  registerSalon(h.io);
  const tel = (id, username) =>
    entre(id, "salon_join_player", { code: CODE, username });
  const sockets = {
    admin: await entre("tv", "salon_join_host", { code: CODE, key: CLE }),
    player: await tel("tel", "Ana"),
    public: await entre("inconnu"),
  };
  await tel("tel2", "Julie");
  addPlayer(salon, "undefined", "tv");
  salon._reclaims = { Julie: "autre" };
  return { h, sockets };
}

export function fermeSalonPro() {
  const g = salonRooms[CODE]?.game;
  clearInterval(g?.interval);
  if (g) disarmAll(g);
  clearTimeout(salonRooms[CODE]?._cleanupTimer);
  delete salonRooms[CODE];
}

// Une manche en cours, à compléter par moment
export const manche = (g, extra) =>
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

// Panne de musique : la manche ratée attend son nouvel essai (outage.js)
export const ATTENTE = {
  phase: "round",
  timerActive: false,
  held: false,
  _starting: false,
  videoOutage: true,
  currentVideo: null,
  buzzer: null,
  _resolving: null,
  timers: [{ type: "outage", dueAt: 0 }],
};
