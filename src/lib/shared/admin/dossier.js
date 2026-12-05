import { clock } from "./stats-utils.js";

// Dossier d'un appel « Appeler un admin » : faits calculés depuis le journal
// du salon (salon.events), jamais devinés. Événements : { seq, t, type, text, data }.

const MIN = 60_000;
export const BEFORE_MS = 60 * MIN;
// Autour de l'appel : ce qui compte pour comprendre pourquoi il appelle
const NEAR_MS = 10 * MIN;
const ROLE = { screen: "La TV", control: "La régie" };

const list = (names) =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} et ${names.at(-1)}`;

function lag(ms) {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.round(s / 60)} min`;
}

/** Retours d'un même téléphone ou écran après un départ : { qui, t }. */
export function reconnections(events) {
  const gone = new Set();
  const out = [];
  for (const e of events) {
    const qui = e.data?.pseudo ?? e.data?.role;
    if (!qui) continue;
    if (e.type === "ecran_parti") gone.add(qui);
    else if (e.type === "ecran_arrive" && gone.delete(qui))
      out.push({ qui, t: e.t });
  }
  return out;
}

function screensFact(events, at) {
  const near = events.filter(
    (e) => e.type === "ecran_parti" && e.t <= at && at - e.t <= NEAR_MS,
  );
  if (!near.length)
    return {
      tag: "écrans",
      tone: "good",
      text: "Aucun écran ni téléphone n'a décroché dans les 10 minutes avant l'appel.",
    };
  const back = reconnections(events).filter((r) => r.t > at - NEAR_MS);
  const parts = [];
  const players = near.filter((e) => e.data.pseudo);
  if (players.length) {
    const names = [...new Set(players.map((e) => e.data.pseudo))];
    const lags = players.map((e) => lag(at - e.t));
    parts.push(
      `${list(names)} ${names.length > 1 ? "ont" : "a"} décroché ${list([...new Set(lags)])} avant l'appel.`,
    );
  }
  for (const e of near.filter((e) => !e.data.pseudo && ROLE[e.data.role]))
    parts.push(`${ROLE[e.data.role]} a décroché à ${clock(e.t)}.`);
  for (const r of back)
    if (near.some((e) => (e.data.pseudo ?? e.data.role) === r.qui))
      parts.push(
        `${ROLE[r.qui] ?? r.qui} ${ROLE[r.qui] ? "est revenue" : "est revenu"} à ${clock(r.t)}.`,
      );
  return { tag: "écrans", tone: "warn", text: parts.join(" ") };
}

function networkFact(events, at) {
  const all = reconnections(events);
  const near = all.filter((r) => Math.abs(r.t - at) <= NEAR_MS);
  const rest = all.length - near.length;
  if (!near.length)
    return {
      tag: "réseau",
      tone: "good",
      text: `Aucune reconnexion autour de l'appel (${rest} le reste de la soirée).`,
    };
  const from = clock(near[0].t);
  const to = clock(near.at(-1).t);
  const wifi = near.length >= 5 && near.length > 3 * rest;
  return {
    tag: "réseau",
    tone: "warn",
    text: `${near.length} reconnexion${near.length > 1 ? "s" : ""} entre ${from} et ${to}, contre ${rest} le reste de la soirée${wifi ? " : Wi-Fi du lieu probable" : ""}.`,
  };
}

function serverFact(events) {
  const errors = events.filter((e) => e.type === "erreur");
  const outages = events.filter(
    (e) => e.type === "note" && /Musique en panne/.test(e.text ?? ""),
  );
  const saturated = events.some((e) => e.type === "journal_sature");
  const parts = [];
  if (errors.length) {
    const names = [...new Set(errors.map((e) => e.data?.handler))];
    parts.push(
      `${errors.length} erreur${errors.length > 1 ? "s" : ""} serveur (${names.join(", ")}).`,
    );
  }
  if (outages.length)
    parts.push(
      `Musique en panne ${outages.length} fois, à ${list(outages.map((e) => clock(e.t)))}.`,
    );
  if (saturated) parts.push("Journal saturé : un écran a envoyé en boucle.");
  return parts.length
    ? { tag: "serveur", tone: "bad", text: parts.join(" ") }
    : {
        tag: "serveur",
        tone: "good",
        text: "Aucune erreur serveur ni panne de musique.",
      };
}

/** Ce que le journal montre, dans l'ordre de la maquette. */
export function dossierFacts(events, call) {
  const at = call.requestedAt;
  return [screensFact(events, at), networkFact(events, at), serverFact(events)];
}

/** En-tête : manche au moment de l'appel, joueurs, manches jouées. */
export function dossierSummary(events, call) {
  const before = events.filter((e) => e.t <= call.requestedAt);
  const manche = before.findLast((e) => e.type === "manche")?.data?.manche;
  const players = new Set(
    events.filter((e) => e.data?.pseudo).map((e) => e.data.pseudo),
  );
  return {
    manche: manche ?? null,
    joueurs: players.size,
    manches: events.filter((e) => e.type === "fin_manche").length,
    parties: events.filter((e) => e.type === "partie_finie").length,
  };
}

/** Frise de la soirée : manches, reconnexions, appel, heure gardée avant. */
export function dossierTimeline(events, call) {
  if (!events.length) return null;
  const start = Math.min(events[0].t, call.requestedAt);
  const end = Math.max(events.at(-1).t, call.requestedAt);
  const span = Math.max(end - start, 1);
  const x = (t) => Math.round(((t - start) / span) * 1000) / 10;
  const rounds = [];
  for (const e of events) {
    if (e.type === "manche") rounds.push({ from: e.t, to: null });
    else if (e.type === "fin_manche" && rounds.at(-1)?.to === null)
      rounds.at(-1).to = e.t;
  }
  return {
    start,
    end,
    rounds: rounds.map((r) => ({
      left: x(r.from),
      width: Math.max(x(r.to ?? r.from + MIN) - x(r.from), 0.4),
    })),
    ticks: reconnections(events).map((r) => x(r.t)),
    call: x(call.requestedAt),
    keep: x(Math.max(call.requestedAt - BEFORE_MS, start)),
  };
}

/** Brouillon de réponse, relu et envoyé par l'admin lui-même. */
export function draftReply(call, facts) {
  const quand = new Date(call.requestedAt).toLocaleString("fr-FR", {
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });
  const constats = facts
    .filter((f) => f.tone !== "good")
    .map((f) => `- ${f.text}`);
  return [
    "Bonjour,",
    "",
    `Désolé de ne pas avoir pu vous répondre pendant votre soirée (appel de ${quand}, salon ${call.code}).`,
    constats.length
      ? `Voici ce que nous avons vu dans le journal de la soirée :\n${constats.join("\n")}`
      : "Le journal de la soirée ne montre ni erreur ni coupure de notre côté.",
    "",
    "Dites-nous si le problème se reproduit, nous regardons tout de suite.",
    "",
    "L'équipe ZIK",
  ].join("\n");
}

/** Onglet et étiquette d'un appel dans la liste. */
export function callState(call, now = Date.now()) {
  if (call.status === "classe")
    return { tab: "classes", label: "classé", tone: "" };
  if (call.answeredAt) {
    const m = Math.max(
      1,
      Math.round((call.answeredAt - call.requestedAt) / MIN),
    );
    return { tab: "repondus", label: `répondu en ${m} min`, tone: "good" };
  }
  const h = Math.floor((now - call.requestedAt) / (60 * MIN));
  return {
    tab: "a_traiter",
    label: h >= 1 ? `sans réponse depuis ${h} h` : "sans réponse",
    tone: "bad",
  };
}
