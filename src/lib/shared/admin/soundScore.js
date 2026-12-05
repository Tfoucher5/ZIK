import { similarity } from "../fuzzy.js";

// Score de confiance d'un extrait candidat (bac du disquaire), de 0 à 100,
// toujours avec ses raisons en mots. Sûr (90 et plus) seulement si le titre
// et l'artiste sont identiques et la version la même ; à écouter de 60 à 89,
// douteux en dessous.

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
  ["mix", "Mix"],
];
const MALUS = 30;
const SURE = 95;
const NOT_SURE = 89;
const REMASTER = /remaster/i;

// « Titre (feat. X) - Remastered 2011 » → « Titre »
const core = (s) =>
  String(s ?? "")
    .replace(/\s*[([][^)\]]*(?:feat|ft\.|with\s|remaster)[^)\]]*[)\]]/gi, "")
    .split(" - ")[0]
    .trim();

const names = (s) =>
  String(s ?? "")
    .split(/\s*(?:,|&|\b(?:et|and|x|feat\.?|ft\.?)(?=\s|$))\s*/i)
    .filter(Boolean);

const versionWords = (text) => {
  const low = String(text ?? "").toLowerCase();
  return VERSIONS.filter(([k]) =>
    new RegExp(k === "karaok" ? `\\b${k}` : `\\b${k}\\b`).test(low),
  ).map(([, w]) => w);
};

function artistScore(ours, theirs) {
  const all = [String(ours ?? ""), ...names(ours)];
  return Math.max(0, ...all.map((n) => similarity(n, String(theirs ?? ""))));
}

export function soundScore(track, cand) {
  const a = core(track.title);
  const b = core(cand.title);
  if (!a || !b) return { score: 0, reasons: ["titre absent"] };
  const title = Math.round(similarity(a, b));
  const artist = Math.round(artistScore(track.artist, cand.artist));
  const reasons = [
    title >= SURE ? "titre identique" : `titre proche à ${title} %`,
    artist >= SURE ? "artiste identique" : `artiste proche à ${artist} %`,
  ];
  let score = Math.round(0.55 * title + 0.45 * artist);
  if (title < SURE || artist < SURE) score = Math.min(score, NOT_SURE);

  const ours = String(track.title ?? "").toLowerCase();
  const other = [
    ...new Set(versionWords(`${cand.title} ${cand.version ?? ""}`)),
  ].filter((w) => !versionWords(ours).includes(w));
  const version = String(cand.version ?? "")
    .replace(/^[([]|[)\]]$/g, "")
    .trim();
  if (other.length) {
    score = Math.max(0, score - MALUS);
    reasons.push(`version ${other.join(", ")}`);
  } else if (
    version &&
    !REMASTER.test(version) &&
    !ours.includes(version.toLowerCase())
  ) {
    score = Math.min(score, NOT_SURE);
    reasons.push(`version « ${version} »`);
  }
  if (!cand.has_preview) {
    score = Math.min(score, 59);
    reasons.push("pas d'extrait");
  }
  return { score, reasons };
}
