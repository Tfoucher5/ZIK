import { describe, it, expect } from "vitest";
import {
  BEFORE_MS,
  callState,
  dossierFacts,
  dossierSummary,
  dossierTimeline,
  draftReply,
  reconnections,
} from "../dossier.js";
import { feedLine, inFilter } from "../dossierFeed.js";

// 21:42 à Paris le 4 décembre 2026
const CALL = Date.UTC(2026, 11, 4, 20, 42);
const MIN = 60_000;
let seq = 0;
const ev = (min, type, data = {}, text = null) => ({
  seq: ++seq,
  t: CALL + min * MIN,
  type,
  data,
  text,
});
const call = (extra = {}) => ({
  id: "c1",
  code: "K7P2QX",
  requestedAt: CALL,
  answeredAt: null,
  closedAt: null,
  status: "a_traiter",
  ...extra,
});

function soiree() {
  seq = 0;
  return [
    ev(-50, "ecran_arrive", { role: "screen" }),
    ev(-49, "ecran_arrive", { role: "player", pseudo: "Noé" }),
    ev(-49, "ecran_arrive", { role: "player", pseudo: "Jade" }),
    ev(-40, "manche", { manche: 1 }),
    ev(-39, "fin_manche", { manche: 1, trouves: 2 }),
    ev(-5, "manche", { manche: 2 }),
    ev(-2, "ecran_parti", { role: "player", pseudo: "Jade" }),
    ev(-0.1, "ecran_parti", { role: "player", pseudo: "Noé" }),
    ev(0, "appel", { callId: "c1" }),
    ev(
      0,
      "aide_message",
      { from: "host" },
      "deux joueurs ne voient plus la manche",
    ),
    ev(1, "ecran_arrive", { role: "player", pseudo: "Noé" }),
    ev(5, "ecran_arrive", { role: "player", pseudo: "Jade" }),
    ev(6, "fin_manche", { manche: 2, trouves: 1 }),
  ];
}

describe("dossier d'un appel", () => {
  it("retrouve les retours d'un téléphone après un départ", () => {
    expect(reconnections(soiree()).map((r) => r.qui)).toEqual(["Noé", "Jade"]);
  });

  it("dit qui a décroché avant l'appel et quand il est revenu", () => {
    const [ecrans, reseau, serveur] = dossierFacts(soiree(), call());
    expect(ecrans).toMatchObject({ tag: "écrans", tone: "warn" });
    expect(ecrans.text).toBe(
      "Jade et Noé ont décroché 2 min et 6 s avant l'appel. Noé est revenu à 21:43. Jade est revenu à 21:47.",
    );
    expect(reseau.text).toBe(
      "2 reconnexions entre 21:43 et 21:47, contre 0 le reste de la soirée.",
    );
    expect(serveur).toMatchObject({ tone: "good" });
  });

  it("beaucoup de reconnexions autour de l'appel : Wi-Fi du lieu probable", () => {
    seq = 0;
    const events = [];
    for (let i = 0; i < 6; i++)
      events.push(
        ev(-3, "ecran_parti", { pseudo: `J${i}` }),
        ev(-2, "ecran_arrive", { pseudo: `J${i}` }),
      );
    expect(dossierFacts(events, call())[1].text).toMatch(
      /Wi-Fi du lieu probable/,
    );
  });

  it("rien d'anormal : trois faits rassurants", () => {
    seq = 0;
    const facts = dossierFacts([ev(-20, "manche", { manche: 1 })], call());
    expect(facts.map((f) => f.tone)).toEqual(["good", "good", "good"]);
  });

  it("erreurs serveur, panne de musique et journal saturé ressortent", () => {
    seq = 0;
    const facts = dossierFacts(
      [
        ev(-3, "erreur", { handler: "salon_submit_guess" }),
        ev(-2, "note", {}, "Musique en panne : la partie attend"),
        ev(-1, "journal_sature", { jetes: 30 }),
      ],
      call(),
    );
    expect(facts[2].tone).toBe("bad");
    expect(facts[2].text).toBe(
      "1 erreur serveur (salon_submit_guess). Musique en panne 1 fois, à 21:40. Journal saturé : un écran a envoyé en boucle.",
    );
  });

  it("la TV qui décroche est nommée", () => {
    seq = 0;
    const [ecrans] = dossierFacts(
      [
        ev(-1, "ecran_parti", { role: "screen" }),
        ev(2, "ecran_arrive", { role: "screen" }),
      ],
      call(),
    );
    expect(ecrans.text).toBe(
      "La TV a décroché à 21:41. La TV est revenue à 21:44.",
    );
  });

  it("en-tête : manche au moment de l'appel, joueurs, manches jouées", () => {
    expect(dossierSummary(soiree(), call())).toEqual({
      manche: 2,
      joueurs: 2,
      manches: 2,
      parties: 0,
    });
  });

  it("frise : manches, reconnexions, appel et heure gardée en pourcentages", () => {
    const line = dossierTimeline(soiree(), call());
    expect(line.rounds).toHaveLength(2);
    expect(line.ticks).toHaveLength(2);
    expect(line.call).toBeCloseTo((50 / 56) * 100, 0);
    expect(line.keep).toBe(0);
    expect(dossierTimeline([], call())).toBeNull();
    expect(BEFORE_MS).toBe(60 * MIN);
  });

  it("brouillon de réponse : les faits anormaux, jamais envoyé seul", () => {
    const text = draftReply(call(), dossierFacts(soiree(), call()));
    expect(text).toMatch(/salon K7P2QX/);
    expect(text).toMatch(/- Jade et Noé ont décroché/);
    expect(text).not.toMatch(/Aucune erreur/);
    expect(draftReply(call(), [])).toMatch(/ni erreur ni coupure/);
  });

  it("range l'appel : sans réponse, répondu, classé", () => {
    expect(callState(call(), CALL + 13 * 60 * MIN)).toEqual({
      tab: "a_traiter",
      label: "sans réponse depuis 13 h",
      tone: "bad",
    });
    expect(callState(call(), CALL + MIN).label).toBe("sans réponse");
    expect(callState(call({ answeredAt: CALL + 3 * MIN })).label).toBe(
      "répondu en 3 min",
    );
    expect(callState(call({ status: "classe", answeredAt: 1 })).tab).toBe(
      "classes",
    );
  });
});

describe("fil autour de l'appel", () => {
  it("chaque événement a sa ligne et son filtre", () => {
    const lines = soiree().map(feedLine);
    expect(lines[6]).toMatchObject({
      who: "Jade",
      what: "a décroché",
      cat: "ecrans",
      tone: "warn",
    });
    expect(lines[8]).toMatchObject({
      who: "Régie",
      what: "appelle un admin",
      tone: "call",
    });
    expect(lines[9].what).toBe("« deux joueurs ne voient plus la manche »");
    expect(lines[4].what).toBe("réponse de la manche 1 (2 ont trouvé)");
    expect(feedLine({ type: "erreur", data: { handler: "x" } }).cat).toBe(
      "erreurs",
    );
    expect(
      feedLine({ type: "note", data: {}, text: "Musique en panne" }).cat,
    ).toBe("erreurs");
    expect(feedLine({ type: "inconnu", data: {} })).toMatchObject({
      what: "inconnu",
      tone: "",
    });
    expect(inFilter(lines[6], "tout")).toBe(true);
    expect(inFilter(lines[6], "regie")).toBe(false);
  });
});
