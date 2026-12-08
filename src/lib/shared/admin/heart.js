// @ts-check
// Textes de /admin/coeur, calculés depuis l'état d'un salon (salonHeart)

/** Durée courte : « 0:06 », « 2:10 », « 1 h 05 ». */
export function span(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h} h ${String(m).padStart(2, "0")}` : `${m}:${ss}`;
}

const STEPS = [
  ["lobby", "Accueil"],
  ["starting", "Lancement"],
  ["media", "Recherche"],
  ["round", "Manche"],
  ["summary", "Réponse"],
  ["gameover", "Fin"],
];

/** Les phases dans l'ordre, la courante allumée. */
export function phaseSteps(h) {
  const at = STEPS.findIndex(([k]) => k === h.step);
  return STEPS.map(([key, label], i) => ({
    key,
    label: key === "round" && h.round ? `${label} · ${h.round}` : label,
    on: i === at,
    done: at > i,
  }));
}

const fin = (h, now) =>
  h.timers.find((t) => t.label === "Fin de manche" && t.at > now);

const finders = (h) =>
  `${h.found} joueur${h.found > 1 ? "s" : ""} sur ${h.players} ${h.found > 1 ? "ont" : "a"}`;
// En QCM, pendant la manche, on sait qui a répondu, pas qui a juste
const during = (h) =>
  `${finders(h)} ${h.qcm ? "déjà répondu" : "déjà trouvé"}.`;

/** La réponse à « qu'est-ce qui se passe chez lui, là ». */
export function headline(h, now) {
  const manche = `Manche ${h.round}/${h.rounds}`;
  const players = `${h.players} joueur${h.players > 1 ? "s" : ""}`;
  switch (h.step) {
    case "lobby":
      return { title: "Accueil des joueurs", sub: `${players} dans le salon.` };
    case "starting":
      return { title: "Lancement de la partie", sub: `${players} prêts.` };
    case "media":
      return {
        title: `${manche} · musique en approche`,
        sub: h.outage
          ? "Musique en panne : la partie attend."
          : "La TV charge l'extrait, le chrono partira avec la musique.",
      };
    case "summary":
      return {
        title: `${manche} · réponse affichée`,
        sub: `${finders(h)} trouvé.`,
      };
    case "gameover":
      return { title: "Partie finie", sub: `Podium affiché, ${players}.` };
  }
  const f = fin(h, now);
  return {
    title: h.paused
      ? `${manche} en pause`
      : `${manche} en cours${f ? ` · fin du chrono dans ${span(f.at - now)}` : ""}`,
    sub: `${h.outage ? "Musique en panne. " : "La musique joue sur la TV. "}${during(h)}`,
  };
}

/** Pastilles d'écrans : TV, régie, téléphones (orange s'il en manque). */
export function screenChips(h) {
  const on = h.players - h.offline.length;
  return [
    {
      label: h.screens ? "TV connectée" : "TV absente",
      tone: h.screens ? "good" : "bad",
    },
    {
      label: h.controls ? "Régie connectée" : "Pas de régie",
      tone: h.controls ? "good" : "",
    },
    {
      label: `${on}/${h.players} téléphone${h.players > 1 ? "s" : ""}`,
      tone: h.offline.length ? "warn" : "good",
    },
  ];
}

/** L'étiquette d'un salon dans la liste de gauche. */
export function listTag(s) {
  if (s.calling) return { label: "appelle", tone: "bad" };
  if (s.hostGone) return { label: "hôte parti", tone: "warn" };
  return { label: "calme", tone: "good" };
}

/** Une ligne de la liste : où il en est. */
export function listSub(s) {
  const where =
    s.phase === "lobby"
      ? "Accueil"
      : s.phase === "gameover"
        ? "Fin"
        : s.phase === "starting"
          ? "Lancement"
          : `Manche ${s.round}/${s.rounds}`;
  return `${where} · ${s.players} joueur${s.players > 1 ? "s" : ""}`;
}
