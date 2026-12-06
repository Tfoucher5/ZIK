// @ts-check
// Textes du poste « Choisir le son », partagés par l'écran et ses tests

export const DESK_PAGE = 50;

export const DESK_FILES = [
  ["reported", "Signalés"],
  ["nosound", "Pas de son"],
  ["sure", "Sûrs à confirmer"],
];

export function scoreLabel(score) {
  if (score >= 90) return "sûr";
  if (score >= 60) return "à écouter";
  return "douteux";
}

export const duration = (s) =>
  Number.isFinite(s) && s > 0
    ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`
    : "";

export function currentSound(t) {
  if (t.youtube_id) return "vidéo YouTube épinglée";
  if (t.video_cache_id) return "vidéo YouTube trouvée seule";
  if (t.deezer_id) return "extrait Deezer";
  return "aucun";
}

export function issueText(issues) {
  if (!issues?.length) return "";
  const n = issues.reduce((s, i) => s + (i.count ?? 1), 0);
  const note = issues.find((i) => i.note)?.note;
  return `Signalé ×${n}${note ? ` : « ${note} »` : ""}.`;
}

/** Titre de la page : ce qui reste à faire dans la file choisie. */
export function deskTitle(file, count) {
  const n = Number(count ?? 0);
  if (!n) return "Rien à reprendre ici";
  const s = n > 1 ? "s" : "";
  const nb = n.toLocaleString("fr-FR");
  return file === "sure"
    ? `${nb} son${s} à confirmer`
    : `${nb} titre${s} à remettre en état`;
}
