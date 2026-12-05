// @ts-check
import { similarity } from "../fuzzy.js";

// Score de confiance d'un extrait candidat (bac du disquaire), de 0 à 100,
// toujours avec ses raisons en mots. Sûr (90 et plus) seulement si le titre
// et l'artiste sont identiques, mêmes numéros et même version ; à écouter de
// 60 à 89, douteux en dessous.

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
const ONLY_REMASTER = /^(\d{4}\s+)?remaster(ed)?(\s+version)?(\s+\d{4})?$/i;
const FEAT = /\b(?:feat|ft)\b\.?|\bwith\s/i;

// Parties entre parenthèses ou après « - » : versions, featurings
const extras = (s) => {
  const t = String(s ?? "");
  const parts = [...t.matchAll(/[([]([^)\]]*)[)\]]/g)].map((x) => x[1]);
  const dash = t.split(" - ").slice(1).join(" - ");
  if (dash) parts.push(dash);
  return parts.map((p) => p.trim()).filter(Boolean);
};

// « Titre (feat. X) - Remastered 2011 » → « Titre »
const core = (s) =>
  String(s ?? "")
    .split(" - ")[0]
    .replace(/\s*[([][^)\]]*[)\]]/g, (p) =>
      FEAT.test(p) || /remaster/i.test(p) ? "" : p,
    )
    .trim();

const numbers = (s) => (String(s).match(/\d+/g) ?? []).join(" ");

const names = (s) =>
  String(s ?? "")
    .split(/\s*(?:,|&|\b(?:et|and|x|feat\.?|ft\.?)(?=\s|$))\s*/i)
    .filter(Boolean);

const versionWords = (parts) => {
  const low = parts.join(" ").toLowerCase();
  return VERSIONS.filter(([k]) =>
    new RegExp(k === "karaok" ? `\\b${k}` : `\\b${k}\\b`).test(low),
  ).map(([, w]) => w);
};

function artistScore(ours, theirs) {
  const t = String(theirs ?? "").trim();
  const o = String(ours ?? "").trim();
  if (!t || !o) return 0;
  return Math.max(...[o, ...names(o)].map((n) => similarity(n, t)));
}

function versionCheck(track, cand) {
  const ours = extras(track.title).map((p) => p.toLowerCase());
  const theirs = [...extras(cand.title), cand.version ?? ""]
    .map((p) => p.replace(/^[([]|[)\]]$/g, "").trim())
    .filter((p) => p && !FEAT.test(p) && !ONLY_REMASTER.test(p));
  const known = versionWords(ours);
  const other = [...new Set(versionWords(theirs))].filter(
    (w) => !known.includes(w),
  );
  if (other.length)
    return { malus: true, reason: `version ${other.join(", ")}` };
  const unknown = theirs.find(
    (p) => !versionWords([p]).length && !ours.includes(p.toLowerCase()),
  );
  return unknown ? { cap: true, reason: `version « ${unknown} »` } : null;
}

export function soundScore(track, cand) {
  const a = core(track.title);
  const b = core(cand.title);
  if (!a || !b) return { score: 0, reasons: ["titre absent"] };
  const sameNumbers = numbers(a) === numbers(b);
  const title = Math.round(similarity(a, b));
  const artist = Math.round(artistScore(track.artist, cand.artist));
  const titleSame = title >= SURE && sameNumbers;
  const reasons = [
    titleSame
      ? "titre identique"
      : sameNumbers
        ? `titre proche à ${title} %`
        : "numéro différent",
    artist >= SURE ? "artiste identique" : `artiste proche à ${artist} %`,
  ];
  let score = Math.round(0.55 * title + 0.45 * artist);
  if (!titleSame || artist < SURE) score = Math.min(score, NOT_SURE);

  const v = versionCheck(track, cand);
  if (v?.malus) score = Math.max(0, score - MALUS);
  if (v?.cap) score = Math.min(score, NOT_SURE);
  if (v) reasons.push(v.reason);
  if (!cand.has_preview) {
    score = Math.min(score, 59);
    reasons.push("pas d'extrait");
  }
  return { score, reasons };
}
