import { describe, it, expect } from "vitest";
import {
  BEFORE_MS,
  callState,
  callWindow,
  completeness,
  dossierFacts,
  dossierSummary,
  dossierTimeline,
  reconnections,
} from "../dossier.js";
import { draftReply, incidentCommand } from "../dossierText.js";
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
    expect(reconnections(soiree()).map((r) => r.key)).toEqual([
      "p:Noé",
      "p:Jade",
    ]);
  });

  it("dit qui a décroché avant l'appel et quand il est revenu", () => {
    const [ecrans, reseau, serveur] = dossierFacts(soiree(), call());
    expect(ecrans).toMatchObject({ tag: "écrans", tone: "warn" });
    expect(ecrans.text).toBe(
      "Jade et Noé ont décroché 2 min et 6 s avant l'appel. Noé est revenu à 21:43. Jade est revenu à 21:47.",
    );
    expect(reseau.text).toBe(
      "2 reconnexions entre 21:43 et 21:47, contre 0 le reste du journal.",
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
    // Aucune reconnexion du tout : pas de « 0 le reste du journal »
    expect(facts[1].text).toBe("Aucune reconnexion autour de l'appel.");
  });

  it("erreurs serveur et panne de musique ressortent", () => {
    seq = 0;
    const facts = dossierFacts(
      [
        ev(-3, "erreur", { handler: "salon_submit_guess" }),
        ev(-2, "note", {}, "Musique en panne : la partie attend"),
      ],
      call(),
    );
    expect(facts[2].tone).toBe("bad");
    expect(facts[2].text).toBe(
      "1 erreur serveur (salon_submit_guess). Musique en panne 1 fois, à 21:40.",
    );
  });

  it("place reprise par un nouveau téléphone sans départ noté : comptée comme reconnexion", () => {
    seq = 0;
    const events = [
      ev(-30, "ecran_arrive", { pseudo: "Lou" }),
      ev(1, "ecran_arrive", { pseudo: "Lou" }),
    ];
    expect(reconnections(events)).toEqual([{ key: "p:Lou", t: CALL + MIN }]);
    expect(dossierFacts(events, call())[1].text).toBe(
      "1 reconnexion à 21:43, contre 0 le reste du journal.",
    );
  });

  it("un joueur nommé « screen » n'est pas la TV", () => {
    seq = 0;
    const events = [
      ev(-5, "ecran_arrive", { role: "screen" }),
      ev(-4, "ecran_arrive", { role: "player", pseudo: "screen" }),
    ];
    expect(reconnections(events)).toEqual([]);
  });

  it("journal vide, coupé, saturé ou troué : dit incomplet, plus rien en vert", () => {
    expect(completeness([]).reasons).toEqual(["aucune ligne gardée"]);
    seq = 0;
    const events = [
      ev(-5, "manche", { manche: 1 }),
      ev(-4, "journal_sature", { jetes: 30 }),
    ];
    events[1].seq = 9;
    const c = completeness(events, { truncated: true });
    expect(c).toEqual({
      ok: false,
      reasons: [
        "trop de lignes, lecture coupée",
        "30 lignes jetées (budget dépassé)",
        "numéros manquants (lot perdu ou reprise du serveur)",
      ],
    });
    const facts = dossierFacts([], call(), completeness([]));
    expect(facts[0]).toMatchObject({ tag: "journal", tone: "warn" });
    expect(facts.slice(1).map((f) => f.tone)).toEqual(["", "", ""]);
    expect(completeness(soiree()).ok).toBe(true);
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
    });
    seq = 0;
    const podium = [
      ev(-9, "manche", { manche: 12 }),
      ev(-2, "partie_finie", { manches: 12 }),
    ];
    expect(dossierSummary(podium, call()).manche).toBeNull();
  });

  it("fenêtre : une heure avant l'appel, jusqu'à la fermeture ou 12 h", () => {
    expect(callWindow(call({ closedAt: CALL + 5 }))).toEqual({
      from: CALL - BEFORE_MS,
      to: CALL + 5,
    });
    expect(callWindow(call()).to).toBe(CALL + 12 * 60 * MIN);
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

  it("brouillon : les décrochages vus, sans code interne, selon que l'appel a eu réponse", () => {
    const facts = dossierFacts(soiree(), call());
    const text = draftReply(call(), facts, { ok: true });
    expect(text).toMatch(/Nous n'avons pas pu vous répondre/);
    expect(text).toMatch(/salon K7P2QX/);
    expect(text).toMatch(/- Jade et Noé ont décroché/);
    expect(
      draftReply(call({ answeredAt: CALL + MIN }), facts, { ok: true }),
    ).toMatch(/Je reviens vers vous/);
    const serveur = [
      { tag: "serveur", tone: "bad", text: "1 erreur serveur (salon_x)." },
    ];
    const t2 = draftReply(call(), serveur, { ok: true });
    expect(t2).toMatch(/souci de notre côté/);
    expect(t2).not.toMatch(/salon_x/);
  });

  it("brouillon : jamais « rien de notre côté » sur un journal incomplet", () => {
    const ok = draftReply(call(), [], { ok: true });
    expect(ok).toMatch(/ni décrochage ni souci de notre côté/);
    const ko = draftReply(call(), [], { ok: false });
    expect(ko).not.toMatch(/ni décrochage/);
    expect(ko).toMatch(/revenons vers vous/);
  });

  it("commande /incident : le salon, l'heure, l'état et l'id du dossier", () => {
    expect(incidentCommand(call())).toMatch(
      /^\/incident Salon K7P2QX, .*resté sans réponse.*id c1\.$/,
    );
    expect(incidentCommand(call({ answeredAt: 1 }))).toMatch(/\(répondu\)/);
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
      who: "Organisateur",
      what: "appelle un admin",
      tone: "appel",
    });
    expect(lines[9].what).toBe("« deux joueurs ne voient plus la manche »");
    expect(lines[4].what).toBe("réponse de la manche 1 (2 ont trouvé)");
    expect(
      feedLine({
        type: "fin_manche",
        data: { manche: 2, trouves: 0, raison: "Temps écoulé !" },
      }).what,
    ).toBe("réponse de la manche 2 (0 ont trouvé · Temps écoulé !)");
    expect(feedLine({ type: "erreur", data: { handler: "x" } }).cat).toBe(
      "erreurs",
    );
    expect(
      feedLine({
        type: "refus",
        data: { handler: "salon_reveal", phase: "summary" },
      }),
    ).toMatchObject({
      who: "Régie",
      what: "salon_reveal refusé hors de sa phase (summary)",
      cat: "regie",
      tone: "warn",
    });
    expect(
      feedLine({ type: "note", data: {}, text: "Musique en panne" }).cat,
    ).toBe("erreurs");
    expect(feedLine({ type: "inconnu", data: {} })).toMatchObject({
      what: "inconnu",
      tone: "",
    });
    expect(lines[0]).toMatchObject({ who: "TV", what: "est arrivée" });
    expect(inFilter(lines[6], "tout")).toBe(true);
    expect(inFilter(lines[6], "regie")).toBe(false);
  });
});
