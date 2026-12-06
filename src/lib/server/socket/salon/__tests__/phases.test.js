import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("../snapshot.js", () => ({
  saveSnapshot: async () => {},
  dropSnapshot: async () => {},
  restoreSalon: async () => {},
  resumeAfterRestart: () => {},
}));
vi.mock("../../../services/music/deezer.js", () => ({
  fetchDeezerTrackPreview: async () => null,
  deezerPreviewMatch: async () => null,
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

// La table seule peut être mise de côté : les cases refusées sont jouées
// directement contre les gardes des handlers
const table = vi.hoisted(() => ({ on: true }));
vi.mock("../phases.js", async (original) => {
  const vrai = await original();
  return {
    ...vrai,
    refusedIn: (name, salon) => (table.on ? vrai.refusedIn(name, salon) : null),
  };
});
const journal = vi.hoisted(() => vi.fn());
vi.mock("../journal.js", async (original) => ({
  ...(await original()),
  record: journal,
}));

const { ROLES } = await import("../../../../shared/protocol/salon.js");
const { LEGIT } = await import("../../__tests__/legit.js");
const { PHASES, ALLOWED, phaseOf } = await import("../phases.js");
const { photo, ouvreSalonPro, fermeSalonPro, manche, ATTENTE } =
  await import("./salonPro.js");
const { salonRooms } = await import("../../../state.js");
const { CODE } = await import("./salonHarness.js");

let h, sockets;

beforeEach(async () => {
  vi.useFakeTimers();
  table.on = true;
  ({ h, sockets } = await ouvreSalonPro());
});
afterEach(() => {
  fermeSalonPro();
  journal.mockClear();
  vi.useRealTimers();
});

const resume = { phase: "summary", timerActive: false };
const cherche = { gen: 3, _resolving: { gen: 3 } };
const pause = { paused: true, pausedAt: Date.now() };
const buzzer = (salon) => (salon.settings.answerMode = "buzzer");
const fin = (g, extra) =>
  Object.assign(g, { phase: "gameover", currentRound: 10, ...extra });

// Chaque phase, depuis chacun des moments d'où elle peut partir
const MOMENTS = [
  ["lobby", "accueil", () => {}],
  ["intermission", "entracte", (g, s) => (s.intermission = { until: null })],
  ["starting", "décompte de la première partie", (g) => (g._starting = true)],
  ["starting", "décompte d'une revanche", (g) => fin(g, { _starting: true })],
  [
    "starting",
    "revanche depuis la réponse",
    (g) => manche(g, { ...resume, _starting: true }),
  ],
  [
    "resolving",
    "première manche cherchée",
    (g) => Object.assign(g, { currentRound: 1, ...cherche }),
  ],
  [
    "resolving",
    "remplaçant cherché en pleine manche",
    (g) => manche(g, { timerActive: false, ...cherche }),
  ],
  [
    "resolving",
    "manche suivante cherchée",
    (g) => manche(g, { ...resume, ...cherche }),
  ],
  [
    "resolving",
    "revanche cherchée",
    (g) => fin(g, { currentRound: 1, ...cherche }),
  ],
  ["media", "musique attendue", (g) => manche(g, { timerActive: false })],
  ["round", "chrono", (g) => manche(g)],
  ["round", "chrono, mode buzzer", (g, s) => (buzzer(s), manche(g))],
  ["paused", "manche en pause", (g) => manche(g, pause)],
  [
    "buzz",
    "buzz à juger",
    (g, s) => (
      buzzer(s),
      manche(g, { ...pause, buzzer: { username: "Julie", at: 1 } })
    ),
  ],
  ["summary", "réponse affichée", (g) => manche(g, resume)],
  [
    "summaryPaused",
    "pause sur la réponse",
    (g) => manche(g, { ...resume, ...pause }),
  ],
  [
    "summaryPaused",
    "manche tenue",
    (g) => manche(g, { ...resume, ...pause, held: true }),
  ],
  [
    "outage",
    "panne entre deux manches",
    (g) => manche(g, { ...resume, videoOutage: true }),
  ],
  ["outage", "panne à la première manche", (g) => (g.videoOutage = true)],
  [
    "media",
    "panne pendant la musique attendue",
    (g) => manche(g, { timerActive: false, videoOutage: true }),
  ],
  [
    "summaryPaused",
    "panne en pause",
    (g) => manche(g, { ...resume, ...pause, held: true, videoOutage: true }),
  ],
  ["outage", "manche ratée en attente", (g) => manche(g, ATTENTE)],
  ["gameover", "podium", (g) => fin(g)],
];

const pose = (poser) => {
  const salon = salonRooms[CODE];
  poser(salon.game, salon);
  return salon;
};
// Effets des arrivées (classement regroupé…) passés avant la photo
const posee = async (poser) => {
  pose(poser);
  await vi.advanceTimersByTimeAsync(10_000);
};

async function joue(cmd) {
  const s = sockets[ROLES[cmd]];
  s.recus.length = 0;
  const avant = photo();
  const emis = h.emissions.length;
  const acks = [];
  for (const payload of LEGIT[cmd])
    await s.handlers[cmd](payload, (r) => acks.push(r));
  await vi.advanceTimersByTimeAsync(10_000);
  return {
    bouge: photo() !== avant,
    emis: h.emissions.slice(emis),
    recus: s.recus,
    acks,
  };
}

describe("table des phases", () => {
  it("chaque phase a ses moments", () => {
    const vues = new Set(MOMENTS.map(([p]) => p));
    expect([...vues].sort()).toEqual([...PHASES].sort());
  });

  it.each(MOMENTS)("%s : %s", (phase, moment, poser) => {
    expect(phaseOf(pose(poser))).toBe(phase);
  });

  it("la table ne cite que des commandes et des phases connues", () => {
    for (const [cmd, phases] of Object.entries(ALLOWED)) {
      expect(ROLES[cmd]).toBeDefined();
      for (const p of phases) expect(PHASES).toContain(p);
    }
  });

  // Tous les états croisés : chaque phase de départ, chaque drapeau que les
  // gardes regardent. Pour chaque commande, chaque état où la table la refuse
  // est joué sans la table : le handler ne faisait déjà rien. « attente » :
  // manche ratée qui attend son nouvel essai pendant une panne de musique
  const DRAPEAUX = "paused timerActive held _starting videoOutage".split(" ");
  const BASES = ["lobby", "round", "summary", "gameover", "attente"];
  // L'attente fixe tous les drapeaux sauf pause, entracte et mode buzzer
  const fixes = DRAPEAUX.slice(1).concat("resolving", "buzzer");
  const etats = BASES.flatMap((base) =>
    Array.from({ length: 2 ** (DRAPEAUX.length + 4) }, (_, n) => {
      const bit = (i) => Boolean(n & (1 << i));
      const flags = Object.fromEntries(DRAPEAUX.map((d, i) => [d, bit(i)]));
      return {
        base,
        ...flags,
        resolving: bit(DRAPEAUX.length),
        buzzer: bit(DRAPEAUX.length + 1),
        intermission: bit(DRAPEAUX.length + 2),
        modeBuzzer: bit(DRAPEAUX.length + 3),
      };
    }),
  ).filter((e) => e.base !== "attente" || !fixes.some((d) => e[d]));
  const poseEtat = (e) => (g, salon) => {
    if (e.modeBuzzer) salon.settings.answerMode = "buzzer";
    if (e.intermission) salon.intermission = { until: null };
    // eslint-disable-next-line no-unused-vars
    const { base, resolving, buzzer, intermission, modeBuzzer, ...flags } = e;
    manche(g, {
      ...flags,
      phase: base,
      gen: 3,
      _resolving: resolving ? { gen: 3 } : null,
      buzzer: buzzer ? { username: "Julie", at: 1 } : null,
      ...(e.paused && { pausedAt: Date.now() }),
      ...(base === "attente" && ATTENTE),
    });
  };

  it.each(Object.keys(ALLOWED))(
    "%s : la table refuse exactement ce que le handler refusait",
    async (cmd) => {
      table.on = false;
      const agitHors = [];
      const agitDans = new Set();
      for (const e of etats) {
        fermeSalonPro();
        ({ h, sockets } = await ouvreSalonPro());
        const salon = pose(poseEtat(e));
        const phase = phaseOf(salon);
        await vi.advanceTimersByTimeAsync(10_000);
        const r = await joue(cmd);
        const ack = r.acks.some((a) => a != null && a.ok !== false);
        if (!(r.bouge || r.emis.length || r.recus.length || ack)) continue;
        if (ALLOWED[cmd].includes(phase)) agitDans.add(phase);
        else agitHors.push(`${phase} ${JSON.stringify(e)}`);
      }
      expect(agitHors).toEqual([]);
      // Pas de case morte : chaque phase permise sert au moins une fois
      expect([...agitDans].sort()).toEqual([...ALLOWED[cmd]].sort());
    },
    120_000,
  );

  it("refus de la régie journalisé, rien ne bouge", async () => {
    await posee((g) => manche(g, resume));
    const r = await joue("salon_reveal");
    expect(r.bouge).toBe(false);
    expect(r.emis).toEqual([]);
    expect(journal).toHaveBeenCalledWith(salonRooms[CODE], "refus", {
      handler: "salon_reveal",
      phase: "summary",
      role: "screen",
    });
  });

  it("refus d'un téléphone : accusé null, rien au journal", async () => {
    await posee((g) => manche(g, resume));
    journal.mockClear();
    const r = await joue("salon_submit_choice");
    expect(r.acks).toEqual(LEGIT.salon_submit_choice.map(() => null));
    expect(journal).not.toHaveBeenCalledWith(
      expect.anything(),
      "refus",
      expect.anything(),
    );
  });

  it("signal automatique de la TV refusé : rien au journal", async () => {
    await posee((g) => manche(g));
    journal.mockClear();
    const r = await joue("salon_music_ready");
    expect(r.bouge).toBe(false);
    expect(journal).not.toHaveBeenCalledWith(
      expect.anything(),
      "refus",
      expect.anything(),
    );
  });

  it("commande dans sa phase : la table laisse passer", async () => {
    await posee((g) => manche(g));
    const r = await joue("salon_reveal");
    expect(r.bouge).toBe(true);
    expect(journal).not.toHaveBeenCalledWith(
      expect.anything(),
      "refus",
      expect.anything(),
    );
  });
});
