import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

vi.mock("../snapshot.js", () => ({
  saveSnapshot: async () => {},
  dropSnapshot: async () => {},
  restoreSalon: async () => {},
  resumeAfterRestart: () => {},
}));
vi.mock("../../../services/music/trackIssues.js", () => ({
  reportTrackIssue: () => {},
}));
vi.mock("../../../config.js", () => {
  const db = new Proxy(function () {}, {
    get: (_, prop) =>
      prop === "then" ? (resolve) => resolve({ data: null, error: null }) : db,
    apply: () => db,
  });
  return { supabase: db, getAdminClient: () => db };
});

const { ouvreSalonPro, fermeSalonPro, manche } = await import("./salonPro.js");
const { salonRooms } = await import("../../../state.js");
const { CODE } = await import("./salonHarness.js");
const { clock } = await import("../clock.js");
const { envoyer } = await import("../../../../components/salon/commande.js");

// Le téléphone d'Ana (components/salon/commande.js) contre le vrai salon :
// sa réponse arrive au serveur, l'accusé se perd, le téléphone renvoie
let sockets, heure;
const vraiNow = clock.now;

// Socket du téléphone : chaque envoi atteint le serveur ; les `perdus`
// premiers accusés se perdent (le téléphone voit un délai dépassé)
function telephone(s, perdus) {
  const envois = [];
  return {
    envois,
    id: "tel",
    connected: true,
    timeout: () => ({
      emit(evt, data, cb) {
        envois.push(data);
        heure += 1000;
        const perdu = envois.length <= perdus;
        s.handlers[evt](structuredClone(data), (...res) => {
          if (!perdu) cb(null, ...res);
        }).then(() => {
          if (perdu) cb(new Error("operation has timed out"));
        });
      },
    }),
  };
}
const fin = () => new Promise((r) => setTimeout(r, 0));
const feedbacks = (s) => s.recus.filter((e) => e === "salon_feedback").length;

beforeEach(async () => {
  ({ sockets } = await ouvreSalonPro());
  heure = Date.now();
  clock.now = () => heure;
  manche(salonRooms[CODE].game, {
    currentTrack: {
      id: "t1",
      cleanArtist: "daft punk",
      cleanTitle: "one more time",
      cleanFeatArtists: [],
    },
  });
  sockets.player.recus.length = 0;
});
afterEach(() => {
  clock.now = vraiNow;
  fermeSalonPro();
});

describe("téléphone : renvoi d'une réponse dont l'accusé se perd", () => {
  it("renvoyée avec le même cmdId, jugée une seule fois", async () => {
    const tel = telephone(sockets.player, 1);
    envoyer(tel, "salon_submit_guess", { guess: "pas ça du tout" });
    for (let i = 0; i < 5; i++) await fin();
    expect(tel.envois).toHaveLength(2);
    expect(tel.envois[1].cmdId).toBe(tel.envois[0].cmdId);
    expect(feedbacks(sockets.player)).toBe(1);
  });

  it("deux réponses tapées : deux cmdId, deux jugées", async () => {
    const tel = telephone(sockets.player, 0);
    envoyer(tel, "salon_submit_guess", { guess: "pas ça" });
    envoyer(tel, "salon_submit_guess", { guess: "toujours pas" });
    for (let i = 0; i < 5; i++) await fin();
    expect(tel.envois[0].cmdId).not.toBe(tel.envois[1].cmdId);
    expect(feedbacks(sockets.player)).toBe(2);
  });

  it("buzz renvoyé : un seul buzz, le buzzer reste à Ana", async () => {
    salonRooms[CODE].settings.answerMode = "buzzer";
    const tel = telephone(sockets.player, 2);
    envoyer(tel, "salon_buzz", {});
    for (let i = 0; i < 8; i++) await fin();
    expect(tel.envois).toHaveLength(3);
    expect(new Set(tel.envois.map((d) => d.cmdId)).size).toBe(1);
    expect(salonRooms[CODE].game.buzzer).toMatchObject({ username: "Ana" });
  });
});
