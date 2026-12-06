// @ts-check
import { clock } from "./stats-utils.js";

// Dossier d'un appel « Appeler un admin » : faits calculés depuis le journal
// du salon (salon.events), jamais devinés. Événements : { seq, t, type, text, data }.

const MIN = 60_000;
export const BEFORE_MS = 60 * MIN;
// Fermeture du salon jamais notée (crash) : la soirée s'arrête là au plus tard
const CLOSE_FALLBACK_MS = 12 * 60 * MIN;
// Autour de l'appel : ce qui compte pour comprendre pourquoi il appelle
const NEAR_MS = 10 * MIN;
const ROLE = { screen: "La TV", control: "La régie" };

/** Ce que garde le dossier : une heure avant l'appel jusqu'à la fermeture. */
export function callWindow(call) {
  return {
    from: call.requestedAt - BEFORE_MS,
    to: call.closedAt ?? call.requestedAt + CLOSE_FALLBACK_MS,
  };
}

const list = (names) =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} et ${names.at(-1)}`;

function lag(ms) {
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.round(s / 60)} min`;
}

// Un joueur et un écran ne se confondent pas, même avec le pseudo « screen »
const keyOf = (d) =>
  d?.pseudo ? `p:${d.pseudo}` : d?.role ? `r:${d.role}` : null;
const nameOf = (key) =>
  key.startsWith("r:") ? (ROLE[key.slice(2)] ?? key.slice(2)) : key.slice(2);

/**
 * Retours d'un même téléphone ou écran : une arrivée après un départ, ou une
 * place reprise par un nouveau téléphone sans départ noté (Wi-Fi qui coupe).
 */
export function reconnections(events) {
  const seen = new Set();
  const out = [];
  for (const e of events) {
    const key = keyOf(e.data);
    if (!key || !["ecran_arrive", "ecran_parti"].includes(e.type)) continue;
    if (e.type === "ecran_arrive" && seen.has(key)) out.push({ key, t: e.t });
    seen.add(key);
  }
  return out;
}

/** Journal complet ? Vide, coupé à la lecture, saturé ou avec un trou de numéros. */
export function completeness(events, { truncated = false } = {}) {
  const reasons = [];
  if (!events.length) reasons.push("aucune ligne gardée");
  if (truncated) reasons.push("trop de lignes, lecture coupée");
  const jetes = events
    .filter((e) => e.type === "journal_sature")
    .reduce((n, e) => n + (e.data?.jetes ?? 0), 0);
  if (jetes) reasons.push(`${jetes} lignes jetées (budget dépassé)`);
  if (events.some((e, i) => i && e.seq !== events[i - 1].seq + 1))
    reasons.push("numéros manquants (lot perdu ou reprise du serveur)");
  return { ok: !reasons.length, reasons };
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
  const parts = [];
  const players = near.filter((e) => e.data.pseudo);
  if (players.length) {
    const names = [...new Set(players.map((e) => e.data.pseudo))];
    const lags = [...new Set(players.map((e) => lag(at - e.t)))];
    parts.push(
      `${list(names)} ${names.length > 1 ? "ont" : "a"} décroché ${list(lags)} avant l'appel.`,
    );
  }
  for (const e of near.filter((e) => !e.data.pseudo && ROLE[e.data.role]))
    parts.push(`${ROLE[e.data.role]} a décroché à ${clock(e.t)}.`);
  const gone = new Set(near.map((e) => keyOf(e.data)));
  for (const r of reconnections(events))
    if (r.t > at - NEAR_MS && gone.delete(r.key))
      parts.push(
        `${nameOf(r.key)} ${r.key.startsWith("r:") ? "est revenue" : "est revenu"} à ${clock(r.t)}.`,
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
      text: `Aucune reconnexion autour de l'appel${rest ? ` (${rest} le reste du journal)` : ""}.`,
    };
  const from = clock(near[0].t);
  const to = clock(near.at(-1).t);
  const when = from === to ? `à ${from}` : `entre ${from} et ${to}`;
  const wifi = near.length >= 5 && near.length > 3 * rest;
  return {
    tag: "réseau",
    tone: "warn",
    text: `${near.length} reconnexion${near.length > 1 ? "s" : ""} ${when}, contre ${rest} le reste du journal${wifi ? " : Wi-Fi du lieu probable" : ""}.`,
  };
}

function serverFact(events) {
  const errors = events.filter((e) => e.type === "erreur");
  // « lente » : passé LENTE_MS (socket/salon/actor.js, 8 s)
  const slow = events.filter((e) => e.type === "lente");
  const outages = events.filter(
    (e) => e.type === "note" && /Musique en panne/.test(e.text ?? ""),
  );
  const parts = [];
  if (errors.length) {
    const names = [...new Set(errors.map((e) => e.data?.handler))];
    parts.push(
      `${errors.length} erreur${errors.length > 1 ? "s" : ""} serveur (${names.join(", ")}).`,
    );
  }
  if (slow.length) {
    const names = [...new Set(slow.map((e) => e.data?.handler))];
    parts.push(
      `${slow.length} commande${slow.length > 1 ? "s" : ""} bloquée${slow.length > 1 ? "s" : ""} plus de 8 s (${names.join(", ")}).`,
    );
  }
  if (outages.length)
    parts.push(
      `Musique en panne ${outages.length} fois, à ${list(outages.map((e) => clock(e.t)))}.`,
    );
  return parts.length
    ? { tag: "serveur", tone: "bad", text: parts.join(" ") }
    : {
        tag: "serveur",
        tone: "good",
        text: "Aucune erreur serveur ni panne de musique.",
      };
}

/**
 * Ce que le journal montre. Journal incomplet : il passe en tête, et rien
 * n'est affirmé « en vert » sur ce qu'il a pu perdre.
 */
export function dossierFacts(events, call, completion = completeness(events)) {
  const facts = [
    screensFact(events, call.requestedAt),
    networkFact(events, call.requestedAt),
    serverFact(events),
  ];
  if (completion.ok) return facts;
  return [
    {
      tag: "journal",
      tone: "warn",
      text: `Journal incomplet : ${completion.reasons.join(", ")}. Il peut manquer des faits ci-dessous.`,
    },
    ...facts.map((f) => (f.tone === "good" ? { ...f, tone: "" } : f)),
  ];
}

/** En-tête : manche en cours à l'appel (aucune au podium), joueurs, manches. */
export function dossierSummary(events, call) {
  const last = events
    .filter((e) => e.t <= call.requestedAt)
    .findLast((e) => e.type === "manche" || e.type === "partie_finie");
  const pseudos = events
    .filter((e) => e.data?.pseudo)
    .map((e) => e.data.pseudo);
  return {
    manche: last?.type === "manche" ? (last.data?.manche ?? null) : null,
    joueurs: new Set(pseudos).size,
    manches: events.filter((e) => e.type === "fin_manche").length,
  };
}

/** Frise du journal : manches, reconnexions, appel, heure gardée avant. */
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
