// @ts-check
// Admin › Réparer : chiffres des puces et problèmes restés derrière la liste.
// La liste s'arrête aux plus signalés ; les totaux du serveur, quand il les
// donne, disent combien il y en a vraiment.

/**
 * @param {{ kind: string }[] | null} issues
 * @param {Record<string, number> | null} totals
 * @param {string} kind « all » ou un type
 */
export function issueTally(issues, totals, kind) {
  const list = issues ?? [];
  const counts =
    totals ??
    list.reduce(
      (c, i) => ({ ...c, all: c.all + 1, [i.kind]: (c[i.kind] ?? 0) + 1 }),
      /** @type {Record<string, number>} */ ({ all: 0 }),
    );
  const shown = list.filter((i) => kind === "all" || i.kind === kind).length;
  return { counts, hidden: Math.max(0, (counts[kind] ?? 0) - shown) };
}

/** @param {number} n */
export const hiddenText = (n) =>
  n === 1
    ? "1 autre attend derrière les plus signalés : il apparaîtra au fil des réparations."
    : `${n} autres attendent derrière les plus signalés : ils apparaîtront au fil des réparations.`;

export const ISSUE_KINDS = {
  video: {
    label: "Vidéo de soirée",
    hint: "Mauvaise vidéo ou mauvais départ en soirée",
  },
  audio: { label: "Audio room", hint: "Pas de son ou mauvais extrait en room" },
  answer: {
    label: "Infos du titre",
    hint: "Artiste ou titre faux, réponse refusée",
  },
};

export const ISSUE_SOURCES = {
  auto: "Détecté",
  host: "Hôte de soirée",
  player: "Joueur",
};

/** Où le problème a été vu : « salon K7P2QX », « room » ou rien. */
export function issueWhere(ctx) {
  if (ctx?.salon) return `salon ${ctx.salon}`;
  if (ctx?.room) return "room";
  return "";
}

/**
 * En-tête de la page : titre et carte « à la chaîne ». Neutre tant que la
 * liste de la vue choisie n'est pas là, ou si le chargement ou le comptage
 * a raté (la liste s'arrête à 200, elle ne fait pas un total).
 * @param {{ view: "open" | "done", loaded: boolean, err: string, totals: Record<string, number> | null }} s
 */
export function issuesHeader({ view, loaded, err, totals }) {
  if (!loaded || err) return { title: "Signalements", chain: "" };
  if (view === "done") return { title: issuesTitle("done", 0), chain: "" };
  if (!totals) return { title: "Signalements", chain: "" };
  const v = totals.video ?? 0;
  return {
    title: issuesTitle("open", totals.all ?? 0),
    chain: v
      ? `${v.toLocaleString("fr-FR")} vidéo${v > 1 ? "s" : ""} de soirée`
      : "",
  };
}

/**
 * Titre de la page selon la vue et le total à faire.
 * @param {"open" | "done"} view
 * @param {number | null} n total ouvert, null pendant le chargement
 */
export function issuesTitle(view, n) {
  if (view === "done") return "Réglés récemment";
  if (n == null) return "Signalements";
  if (!n) return "Rien à réparer";
  const nb = n.toLocaleString("fr-FR");
  return `${nb} problème${n > 1 ? "s" : ""} à régler`;
}
