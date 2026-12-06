import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fc from "fast-check";

// Test de modèle de ZIK Soirée : des suites de gestes tirées au hasard (régie,
// TV, téléphones, temps qui passe, redémarrage du serveur) sur le vrai moteur.
// Après chaque geste, les règles qui font une soirée réussie doivent tenir.
// Seuls la base, YouTube et les extraits sont simulés. Un échec donne la plus
// petite suite qui casse, rejouable avec le seed affiché.
vi.mock("../../../config.js", () => {
  const db = new Proxy(function () {}, {
    get: (_, prop) =>
      prop === "then"
        ? (resolve) => resolve({ data: lignes(), error: null })
        : db,
    apply: () => db,
  });
  let table = null;
  const lignes = () => (table === "custom_playlist_tracks" ? LIGNES : null);
  const client = {
    from: (t) => ((table = t), db),
    rpc: async () => ({ data: null, error: null }),
    schema: () => client,
  };
  return { supabase: client, getAdminClient: () => client };
});
vi.mock("../../../services/music/deezer.js", () => ({
  fetchDeezerTrackPreview: async () => null,
  deezerPreviewMatch: async () => null,
  iTunesPreviewMatch: async () => null,
}));
vi.mock("../../../services/music/trackIssues.js", async (original) => ({
  ...(await original()),
  reportTrackIssue: () => {},
}));

const LIGNES = [
  "Papillon",
  "Hippopo",
  "Kaleido",
  "Xylo",
  "Bergamo",
  "Clafou",
].map((title, i) => ({
  id: `ligne${i}`,
  position: i,
  tracks: {
    id: `t${i}`,
    artist: `Zorglub${i}`,
    title,
    youtube_id: `video${i}`,
  },
}));

const { salonRooms } = await import("../../../state.js");
const { registerSalon, createSalonRoom } = await import("../index.js");
const { serializeSalon, reviveSalon } = await import("../snapshot.js");
const { cleanupNow } = await import("../timers.js");
const { disarmAll } = await import("../alarms.js");
const { phaseOf, PHASES } = await import("../phases.js");
const { undeclared } = await import("../shape.js");
const { makeIo, makeSocket } = await import("./salonHarness.js");

const PSEUDOS = ["Ana", "Bob", "Cléo"];
const MEDIA = /"(videoId|audioUrl|hostInfo|startSeconds)"|video\d/;

let h, salon, ecrans, tels, erreurs;
let n = 0;
const id = (nom) => `${nom}-${++n}`;

async function entre(id, evt, payload) {
  const s = makeSocket(id, h.rooms);
  s.recus = [];
  s.emit = (event, p) => s.recus.push({ event, p });
  h.io.sockets.sockets.set(id, s);
  h.connecte(s);
  if (evt) await s.handlers[evt](payload, () => {});
  return s;
}

const code = () => salon.code;
const regie = () => ecrans.regie;
const tv = () => ecrans.tv;

// Le téléphone se (re)connecte avec son jeton, comme après une coupure
async function telephone(u) {
  const avant = tels[u];
  avant?.deconnecte();
  const token = avant?.recus.findLast((r) => r.event === "salon_joined")?.p
    ?.token;
  tels[u] = await entre(id(`tel-${u}`), "salon_join_player", {
    code: code(),
    username: u,
    token,
  });
}

async function ouvreEcrans() {
  const key = salon.adminKey;
  ecrans = {
    tv: await entre(id("tv"), "salon_join_host", { code: code(), key }),
    regie: await entre(id("regie"), "salon_join_control", {
      code: code(),
      key,
    }),
  };
}

const geste = (nom, fn) => ({ nom, fn, toString: () => nom });
const envoie = (socket, evt, payload = {}) =>
  socket().handlers[evt]?.(payload, () => {});
const joueur = fc.constantFrom(...PSEUDOS);

const redemarre = async () => {
  // Comme un déploiement : l'instantané passe par la base, le serveur repart
  const vieux = salonRooms[code()];
  if (!vieux) return;
  const etat = JSON.parse(JSON.stringify(serializeSalon(vieux)));
  clearInterval(vieux.game.interval);
  disarmAll(vieux.game);
  clearTimeout(vieux._cleanupTimer);
  clearTimeout(vieux._hostDcTimer);
  for (const p of Object.values(vieux.players)) clearTimeout(p._dcTimer);
  salon = reviveSalon(etat);
  salonRooms[code()] = salon;
  for (const s of [tv(), regie(), ...Object.values(tels)]) s.deconnecte();
  tels = {};
  await ouvreEcrans();
};

const repondJuste = (u) => {
  const t = salonRooms[code()]?.game.currentTrack;
  if (!t || !tels[u]) return;
  const guess = `${t.title} ${t.mainArtist ?? t.artist}`;
  return tels[u].handlers.salon_submit_guess({ guess });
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
const regieFait = (evt, payload) => () => envoie(regie, evt, payload);

// Pondéré pour que les parties aillent souvent jusqu'au podium
const GESTES = fc.oneof(
  ...[
    [2, "lancer", regieFait("salon_start")],
    [5, "musique", () => envoie(tv, "salon_music_ready")],
    [1, "vidéo illisible", illisible],
    [1, "panne", panne],
    [1, "révéler", regieFait("salon_reveal")],
    [2, "suivante", regieFait("salon_next_round")],
    [1, "pause", regieFait("salon_pause")],
    [1, "reprise", regieFait("salon_resume")],
    [1, "finir", regieFait("salon_end_game")],
    [1, "revanche", regieFait("salon_restart")],
    [1, "entracte", regieFait("salon_intermission", { minutes: 5 })],
    [1, "manuel", regieFait("salon_update_settings", { manualNext: true })],
    [1, "redémarrage", redemarre],
  ].map(([weight, nom, fn]) => ({
    weight,
    arbitrary: fc.constant(geste(nom, fn)),
  })),
  ...[
    [1, "arrivée", telephone],
    [2, "buzz", (u) => tels[u]?.handlers.salon_buzz({})],
    [5, "juste", repondJuste],
    [1, "faux", (u) => tels[u]?.handlers.salon_submit_guess({ guess: "non" })],
    [1, "coupure", (u) => tels[u]?.deconnecte()],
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
          tels[u]?.handlers.salon_submit_choice({ choiceIndex: c }, () => {}),
        ),
      ),
  },
  {
    weight: 5,
    arbitrary: fc
      .integer({ min: 1, max: 40 })
      .map((s) => geste(`${s} s`, () => vi.advanceTimersByTimeAsync(s * 1000))),
  },
);

// Ce que les salles du salon et des joueurs ont reçu
function vuParTelephones(depuis) {
  const ids = new Set(Object.values(tels).map((s) => s.id));
  const salles = [`salon:${code()}`, `salon:players:${code()}`];
  return h.emissions
    .slice(depuis)
    .filter((e) => e.cibles.some((c) => salles.includes(c) || ids.has(c)));
}

function regles(etape) {
  const s = salonRooms[code()];
  if (!s) return;
  const g = s.game;
  expect(undeclared(s), etape).toEqual([]);
  expect(PHASES, etape).toContain(phaseOf(s));
  expect(g.currentRound, etape).toBeLessThanOrEqual(s.settings.maxRounds);
  expect(g.history.length, etape).toBeLessThanOrEqual(g.currentRound);
  // Aucun titre joué deux fois ni compté deux fois dans la file
  const titres = [...g.played, ...g.sessionPlaylist];
  expect(new Set(titres).size, etape).toBe(titres.length);
  // Une échéance notée = un minuteur armé, et l'inverse
  expect(g.timers.map((t) => t.type).sort(), etape).toEqual(
    Object.keys(g._alarms ?? {}).sort(),
  );
  for (const p of [
    ...Object.values(s.players),
    ...Object.values(s.departed ?? {}),
  ])
    expect(
      Number.isInteger(p.score) && p.score >= 0,
      `${etape} : score de ${p.username}`,
    ).toBe(true);
  // L'instantané se relit à tout moment
  const relu = reviveSalon(JSON.parse(JSON.stringify(serializeSalon(s))));
  expect(undeclared(relu), etape).toEqual([]);
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  erreurs = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("test de modèle de la soirée", () => {
  it("toute suite de gestes garde la soirée saine", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom("free", "multiple", "buzzer"),
        fc.array(GESTES, { minLength: 1, maxLength: 80, size: "max" }),
        async (answerMode, gestes) => {
          h = makeIo();
          registerSalon(h.io);
          const ouvert = await createSalonRoom({
            playlistIds: ["11111111-1111-1111-1111-111111111111"],
            settings: { maxRounds: 4 },
          });
          salon = salonRooms[ouvert.code];
          // Le buzzer est réservé au Pro : salon Pro pour tous les modes
          salon.pro = true;
          salon.settings.answerMode = answerMode;
          tels = {};
          await ouvreEcrans();
          for (const u of PSEUDOS) await telephone(u);
          erreurs.mockClear();
          try {
            for (const [i, g] of gestes.entries()) {
              const depuis = h.emissions.length;
              await g.fn();
              await vi.advanceTimersByTimeAsync(0);
              const etape = `geste ${i + 1} (${g.nom})`;
              expect(erreurs, etape).not.toHaveBeenCalled();
              const vus = [
                vuParTelephones(depuis),
                Object.values(tels).map((t) => t.recus),
              ];
              expect(JSON.stringify(vus), etape).not.toMatch(MEDIA);
              regles(etape);
            }
          } finally {
            cleanupNow(code(), h.io);
            vi.clearAllTimers();
          }
        },
      ),
      { numRuns: 150 },
    );
  }, 300_000);
});
