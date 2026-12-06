import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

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

const { ROLES } = await import("../../../../shared/protocol/salon.js");
const { LEGIT } = await import("../../__tests__/legit.js");
const { photo, ouvreSalonPro, fermeSalonPro, manche } =
  await import("./salonPro.js");
const { salonRooms } = await import("../../../state.js");
const { CODE } = await import("./salonHarness.js");

let h, sockets, erreurs;

beforeEach(async () => {
  vi.useFakeTimers();
  signale.mockClear();
  erreurs = vi.spyOn(console, "error").mockImplementation(() => {});
  ({ h, sockets } = await ouvreSalonPro());
});
afterEach(() => {
  fermeSalonPro();
  erreurs.mockRestore();
  vi.useRealTimers();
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
