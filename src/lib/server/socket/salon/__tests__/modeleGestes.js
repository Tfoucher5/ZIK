import { vi } from "vitest";
import fc from "fast-check";
import { salonRooms } from "../../../state.js";
import { serializeSalon, reviveSalon } from "../snapshot.js";
import { disarmAll } from "../alarms.js";
import { makeSocket } from "./salonHarness.js";

// Soirée jouée par le test de modèle (modele.test.js) : écrans, téléphones et
// les gestes tirés au hasard. `soiree` est l'état partagé avec le test.
export const PSEUDOS = ["Ana", "Bob", "Cléo"];
export const soiree = { h: null, salon: null, ecrans: null, tels: {} };
// Recherche de vidéo en panne côté serveur (incident du 30/10), lue par le
// faux tracks.js du test
export const recherche = { panne: false, lente: false, extrait: false };

let n = 0;
const id = (nom) => `${nom}-${++n}`;
export const code = () => soiree.salon.code;
const regie = () => soiree.ecrans.regie;
const tv = () => soiree.ecrans.tv;

async function entre(nom, evt, payload) {
  const { h } = soiree;
  const s = makeSocket(id(nom), h.rooms);
  s.recus = [];
  s.emit = (event, p) => {
    s.recus.push({ event, p });
    if (event === "salon_joined") s.token = p?.token;
  };
  h.io.sockets.sockets.set(s.id, s);
  h.connecte(s);
  if (evt) await s.handlers[evt](payload, () => {});
  return s;
}

// Le téléphone se (re)connecte avec son jeton, comme après une coupure
export async function telephone(u) {
  const { tels } = soiree;
  tels[u]?.deconnecte();
  tels[u] = await entre(`tel-${u}`, "salon_join_player", {
    code: code(),
    username: u,
    token: tels[u]?.token,
  });
}

export async function ouvreEcrans() {
  const key = soiree.salon.adminKey;
  soiree.ecrans = {
    tv: await entre("tv", "salon_join_host", { code: code(), key }),
    regie: await entre("regie", "salon_join_control", { code: code(), key }),
  };
}

// Comme un déploiement : l'instantané passe par la base, le serveur repart
async function redemarre() {
  const vieux = salonRooms[code()];
  if (!vieux) return;
  const etat = JSON.parse(JSON.stringify(serializeSalon(vieux)));
  clearInterval(vieux.game.interval);
  disarmAll(vieux.game);
  clearTimeout(vieux._cleanupTimer);
  clearTimeout(vieux._hostDcTimer);
  for (const p of Object.values(vieux.players)) clearTimeout(p._dcTimer);
  soiree.salon = reviveSalon(etat);
  salonRooms[code()] = soiree.salon;
  const { ecrans, tels } = soiree;
  for (const s of [ecrans.tv, ecrans.regie, ...Object.values(tels)])
    s.deconnecte();
  soiree.tels = {};
  await ouvreEcrans();
}

const geste = (nom, fn) => ({ nom, fn, toString: () => nom });
const envoie = (socket, evt, payload = {}) =>
  socket().handlers[evt]?.(payload, () => {});
const regieFait = (evt, payload) => () => envoie(regie, evt, payload);
const tel = (u) => soiree.tels[u]?.handlers ?? {};
const joueur = fc.constantFrom(...PSEUDOS);

const repondJuste = (u) => {
  const t = salonRooms[code()]?.game.currentTrack;
  if (t)
    return tel(u).salon_submit_guess?.({ guess: `${t.title} ${t.artist}` });
};

// La TV signale la vidéo qu'elle a reçue
const illisible = () =>
  envoie(tv, "salon_video_failed", {
    videoId: salonRooms[code()]?.game.currentVideo?.id ?? "",
  });
const panne = async () => {
  for (let i = 0; i < 4; i++) {
    await illisible();
    await vi.advanceTimersByTimeAsync(0);
  }
};
// Les vidéos trouvées à l'accueil sont gardées : on les oublie aussi
const regleRecherche = (etat) => () => {
  Object.assign(recherche, etat);
  salonRooms[code()]?.game.videos?.clear();
};
const attend = (s) =>
  geste(`${s} s`, () => vi.advanceTimersByTimeAsync(s * 1000));

// Pondéré pour que les parties aillent souvent jusqu'au podium
export const GESTES = fc.oneof(
  ...[
    [2, "lancer", regieFait("salon_start")],
    [5, "musique", () => envoie(tv, "salon_music_ready")],
    [1, "vidéo illisible", illisible],
    [1, "panne", panne],
    [1, "recherche en panne", regleRecherche({ panne: true })],
    [1, "recherche lente", regleRecherche({ lente: true })],
    [1, "recherche revenue", regleRecherche({ panne: false, lente: false })],
    [1, "extraits", () => (recherche.extrait = true)],
    [1, "révéler", regieFait("salon_reveal")],
    [2, "suivante", regieFait("salon_next_round")],
    [1, "pause", regieFait("salon_pause")],
    [1, "reprise", regieFait("salon_resume")],
    [1, "finir", regieFait("salon_end_game")],
    [1, "revanche", regieFait("salon_restart")],
    [1, "entracte", regieFait("salon_intermission", { minutes: 5 })],
    [1, "manuel", regieFait("salon_update_settings", { manualNext: true })],
    [1, "réglage", regieFait("salon_update_settings", { roundDuration: 20 })],
    [1, "redémarrage", redemarre],
  ].map(([weight, nom, fn]) => ({
    weight,
    arbitrary: fc.constant(geste(nom, fn)),
  })),
  ...[
    [1, "arrivée", telephone],
    [2, "buzz", (u) => tel(u).salon_buzz?.({})],
    [5, "juste", repondJuste],
    [1, "faux", (u) => tel(u).salon_submit_guess?.({ guess: "non" })],
    [1, "coupure", (u) => soiree.tels[u]?.deconnecte()],
  ].map(([weight, nom, fn]) => ({
    weight,
    arbitrary: joueur.map((u) => geste(`${nom} ${u}`, () => fn(u))),
  })),
  {
    weight: 2,
    arbitrary: fc
      .boolean()
      .map((correct) =>
        geste(`jugé ${correct}`, regieFait("salon_buzz_judge", { correct })),
      ),
  },
  {
    weight: 3,
    arbitrary: fc
      .tuple(joueur, fc.integer({ min: 0, max: 3 }))
      .map(([u, c]) =>
        geste(`case ${c} ${u}`, () =>
          tel(u).salon_submit_choice?.({ choiceIndex: c }, () => {}),
        ),
      ),
  },
  { weight: 5, arbitrary: fc.integer({ min: 1, max: 40 }).map(attend) },
  // Assez long pour qu'un joueur coupé quitte la partie (grâce de 10 min)
  { weight: 1, arbitrary: fc.constant(attend(11 * 60)) },
);
