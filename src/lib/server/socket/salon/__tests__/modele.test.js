import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import fc from "fast-check";

// Test de modèle de ZIK Soirée : des suites de gestes tirées au hasard (régie,
// TV, téléphones, temps qui passe, redémarrage du serveur) sur le vrai moteur.
// Après chaque geste, les règles qui font une soirée réussie doivent tenir.
// Seuls la base, YouTube et les extraits sont simulés, le hasard du moteur
// vient de fast-check : un échec donne la plus petite suite qui casse, à
// rejouer en passant le seed et le path affichés à fc.assert.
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
  deezerPreviewMatch: async (artist, title) => {
    const { recherche } = await import("./modeleGestes.js");
    return recherche.extrait
      ? `https://cdnt-preview.dzcdn.net/${title}.mp3`
      : null;
  },
  iTunesPreviewMatch: async () => null,
}));
vi.mock("../tracks.js", async (original) => {
  const vrai = await original();
  const knownVideo = async (...args) => {
    const { recherche } = await import("./modeleGestes.js");
    if (recherche.lente) await new Promise((r) => setTimeout(r, 3000));
    if (recherche.panne) throw new Error("fetch failed");
    return vrai.knownVideo(...args);
  };
  return { ...vrai, knownVideo };
});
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
const { clock } = await import("../clock.js");
const { phaseOf, PHASES } = await import("../phases.js");
const { undeclared } = await import("../shape.js");
const { makeIo } = await import("./salonHarness.js");
const { soiree, recherche, code, telephone, ouvreEcrans, GESTES, PSEUDOS } =
  await import("./modeleGestes.js");

const MEDIA = /"(videoId|audioUrl|hostInfo|startSeconds)"|video\d/;
// Manche pas encore révélée : ni titre ni artiste vers les téléphones
const CACHEE = ["media", "round", "paused", "buzz", "outage", "resolving"];
let erreurs;

// Ce que les téléphones ont reçu pendant le geste : salles du salon et des
// joueurs, envois directs
function vuParTelephones(depuis) {
  const { h, tels } = soiree;
  const ids = new Set(Object.values(tels).map((s) => s.id));
  const salles = [`salon:${code()}`, `salon:players:${code()}`];
  const salles_ = h.emissions
    .slice(depuis)
    .filter((e) => e.cibles.some((c) => salles.includes(c) || ids.has(c)));
  const directs = Object.values(tels).flatMap((t) => t.recus.splice(0));
  return [...salles_, ...directs];
}

function secrets(etape, vus) {
  expect(JSON.stringify(vus), etape).not.toMatch(MEDIA);
  const s = salonRooms[code()];
  const t = s?.game.currentTrack;
  // En QCM, les cases portent les titres : la bonne n'est jamais désignée
  if (!t || !CACHEE.includes(phaseOf(s))) return;
  const qcm = s.settings.answerMode === "multiple";
  const cache = qcm
    ? /correctChoiceIndex/
    : new RegExp(`${t.title}|${t.artist}`);
  for (const v of vus)
    if (v.event !== "salon_round_end")
      expect(JSON.stringify(v), `${etape} : ${v.event}`).not.toMatch(cache);
}

function regles(etape) {
  const s = salonRooms[code()];
  if (!s) return;
  const g = s.game;
  expect(undeclared(s), etape).toEqual([]);
  expect(PHASES, etape).toContain(phaseOf(s));
  expect(g.currentRound, etape).toBeLessThanOrEqual(s.settings.maxRounds);
  // Une manche lancée se joue : au plus une d'avance sur l'historique, aucune
  // entre deux manches ni pendant une panne
  const avance = g.currentRound - g.history.length;
  expect(avance, etape).toBeGreaterThanOrEqual(0);
  const entre = ["summary", "summaryPaused", "outage"].includes(phaseOf(s));
  expect(avance, etape).toBeLessThanOrEqual(entre ? 0 : 1);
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

// Titre injouable passé : journalisé exprès, ce n'est pas une panne du moteur
const imprevues = () =>
  erreurs.mock.calls.filter(([m]) => !String(m).startsWith("Salon skip"));

// Hasard du moteur rejouable : suite tirée de la graine de fast-check
const suite = (graine) => () => {
  graine = (graine + 0x6d2b79f5) | 0;
  let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
  t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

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
        fc.integer(),
        fc.array(GESTES, { minLength: 1, maxLength: 80, size: "max" }),
        async (answerMode, graine, gestes) => {
          const hasard = clock.random;
          clock.random = suite(graine);
          recherche.panne = false;
          recherche.lente = false;
          recherche.extrait = false;
          vi.setSystemTime(new Date("2026-12-06T21:00:00Z"));
          const h = (soiree.h = makeIo());
          registerSalon(h.io);
          const ouvert = await createSalonRoom({
            playlistIds: ["11111111-1111-1111-1111-111111111111"],
            settings: { maxRounds: 4 },
          });
          const salon = (soiree.salon = salonRooms[ouvert.code]);
          // Le buzzer est réservé au Pro : salon Pro pour tous les modes
          salon.pro = true;
          salon.settings.answerMode = answerMode;
          soiree.tels = {};
          await ouvreEcrans();
          for (const u of PSEUDOS) await telephone(u);
          erreurs.mockClear();
          try {
            for (const [i, g] of gestes.entries()) {
              const depuis = soiree.h.emissions.length;
              const enPause = salonRooms[code()]?.game.paused;
              await g.fn();
              await vi.advanceTimersByTimeAsync(0);
              const etape = `geste ${i + 1} (${g.nom})`;
              // En pause du début à la fin du geste : la TV ne joue rien
              if (enPause && salonRooms[code()]?.game.paused) {
                const partis = soiree.h.emissions.slice(depuis);
                for (const e of ["salon_round_start", "salon_use_audio"])
                  expect(
                    partis.map((x) => x.event),
                    etape,
                  ).not.toContain(e);
              }
              expect(imprevues(), etape).toEqual([]);
              secrets(etape, vuParTelephones(depuis));
              regles(etape);
            }
          } finally {
            cleanupNow(code(), soiree.h.io);
            vi.clearAllTimers();
            clock.random = hasard;
          }
        },
      ),
      { numRuns: 150 },
    );
  }, 300_000);
});
