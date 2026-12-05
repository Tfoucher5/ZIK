import { similarity } from "../fuzzy.js";

// Score de confiance d'un extrait candidat (bac du disquaire), de 0 à 100,
// toujours avec ses raisons en mots. Seuils de la maquette : sûr à partir de
// 90, à écouter de 60 à 89, douteux en dessous.

// Mots qui trahissent une autre version que le titre du catalogue
const VERSIONS = [
  ["live", "Live"],
  ["remix", "Remix"],
  ["karaok", "Karaoké"],
  ["paroles", "Paroles"],
  ["lyrics", "Paroles"],
  ["instrumental", "Instrumental"],
  ["acoustic", "Acoustique"],
  ["acoustique", "Acoustique"],
  ["cover", "Reprise"],
  ["reprise", "Reprise"],
  ["edit", "Édition"],
  ["mix", "Mix"],
];
const MALUS = 30;

// « Titre (feat. X) - Remastered 2011 » → « Titre »
const core = (s) =>
  String(s ?? "")
    .replace(/\s*[([][^)\]]*(?:feat|ft\.|with|remaster)[^)\]]*[)\]]/gi, "")
    .split(" - ")[0]
    .trim();

function versionWords(text) {
  const low = String(text ?? "").toLowerCase();
  return VERSIONS.filter(([k]) => new RegExp(`\\b${k}`).test(low)).map(
    ([, w]) => w,
  );
}

export function soundScore(track, cand) {
  const title = Math.round(similarity(core(track.title), core(cand.title)));
  const artist = Math.round(similarity(track.artist ?? "", cand.artist ?? ""));
  const reasons = [];
  reasons.push(
    title >= 95 ? "titre identique" : `titre proche à ${title} %`,
    artist >= 95 ? "artiste identique" : `artiste proche à ${artist} %`,
  );
  let score = Math.round(0.55 * title + 0.45 * artist);
  const ours = new Set(versionWords(track.title));
  const other = [
    ...new Set(versionWords(`${cand.title} ${cand.version ?? ""}`)),
  ].filter((w) => !ours.has(w));
  if (other.length) {
    score = Math.max(0, score - MALUS);
    reasons.push(`version ${other.join(", ")}`);
  }
  if (!cand.preview_url) {
    score = Math.min(score, 59);
    reasons.push("pas d'extrait");
  }
  return { score, reasons };
}

export function scoreLabel(score) {
  if (score >= 90) return "sûr";
  if (score >= 60) return "à écouter";
  return "douteux";
}
