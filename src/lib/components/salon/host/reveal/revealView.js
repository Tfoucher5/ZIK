// Révélation sans clip : ce que montre la zone du clip, selon le mode et la
// manche spéciale. Rien que des pseudos et des nombres venus du serveur.

import { FLASH_S, SPECIALS } from "../../../../data/salonOptions.js";
import { nameHue } from "../../../../shared/utils.js";

const sec = (s) => `${String(s).replace(".", ",")} s`;
const MAX_NAMES = 3;

export const artistOf = (answer) => (answer ?? "").split(" - ")[0].trim();

export const hue = (name) => nameHue(name ?? "");

/** Initiales de la pochette générée : deux lettres ou chiffres, ponctuation ignorée. */
export function initials(name) {
  const words = (name ?? "")
    .split(/\s+/)
    .map((w) => [...w].filter((c) => /[\p{L}\p{N}]/u.test(c)))
    .filter((w) => w.length);
  const s =
    words.length > 1
      ? words[0][0] + words[1][0]
      : (words[0] ?? []).slice(0, 2).join("");
  return s.toUpperCase() || "?";
}

export function sticker(special) {
  if (special === "double") return { big: "×2", small: "points" };
  if (special === "flash") return { big: `${FLASH_S} s`, small: "d'écoute" };
  return null;
}

/** Sur-titre du bandeau : manche spéciale, raison de fin, type d'œuvre. */
export function bandKicker(roundEnd) {
  return [
    SPECIALS[roundEnd.reveal?.special]?.label,
    roundEnd.reason,
    roundEnd.work?.label,
  ]
    .filter(Boolean)
    .join(" · ");
}

// Toute la salle peut rater son buzz : trois pseudos, puis le compte
function names(list) {
  if (list.length <= MAX_NAMES) return list.join(", ");
  const rest = list.length - MAX_NAMES;
  return `${list.slice(0, MAX_NAMES).join(", ")} et ${rest} ${rest > 1 ? "autres" : "autre"}`;
}

const missed = (list, when = "") =>
  list.length
    ? `${list.length > 1 ? "Buzz ratés" : "Buzz raté"}${when} : ${names(list)}.`
    : null;

function parts(p) {
  if (!p || (!p.title && !p.artist)) return null;
  const s = [
    p.both && `titre et artiste : ${p.both}`,
    p.title && `titre seul : ${p.title}`,
    p.artist && `artiste seul : ${p.artist}`,
  ]
    .filter(Boolean)
    .join(" · ");
  return s[0].toUpperCase() + s.slice(1);
}

function buzzed(rv) {
  const s = rv.fastest?.s;
  return {
    kind: "buzz",
    kicker: "A buzzé",
    name: rv.fastest.username,
    stamp: s == null ? "Bonne réponse" : `Bonne réponse · ${sec(s)}`,
    note: missed(rv.buzzMisses ?? [], " juste avant"),
  };
}

/** Le côté droit de la zone du clip, ou null (révélation d'avant la mise à jour). */
export function revealSide(rv, correctIndex = null) {
  if (!rv) return null;
  if (rv.mode === "multiple" && rv.votes?.length)
    return {
      kind: "votes",
      kicker: "Les votes",
      rows: rv.votes.map((v, i) => ({ ...v, right: i === correctIndex })),
    };
  if (rv.mode === "buzzer" && rv.fastest) return buzzed(rv);

  const count = { kind: "count", n: rv.found, of: rv.players };
  if (!rv.found)
    return {
      ...count,
      kicker: "Personne ne l'a eue",
      note: rv.closest
        ? `Le plus proche : ${rv.closest}.`
        : missed(rv.buzzMisses ?? []),
    };
  if (rv.special === "flash")
    return {
      ...count,
      kicker: `Trouvé en ${FLASH_S} s d'écoute`,
      note: `La musique s'est arrêtée au bout de ${FLASH_S} secondes.`,
    };
  return {
    ...count,
    kicker: rv.found > 1 ? "Ont trouvé" : "A trouvé",
    note: parts(rv.parts),
  };
}

/** « Le plus rapide » et « Série » du bandeau. Au buzzer sans clip, le buzz le dit déjà. */
export function bandStats(rv, firstFinder, { clip = false } = {}) {
  if (!rv)
    return firstFinder ? [{ label: "Le plus rapide", value: firstFinder }] : [];
  const out = [];
  if (rv.fastest && (clip || rv.mode !== "buzzer")) {
    const { username, s } = rv.fastest;
    out.push({
      label: "Le plus rapide",
      value: s == null ? username : `${username} · ${sec(s)}`,
    });
  }
  if (rv.streak)
    out.push({
      label: "Série",
      value: `${rv.streak.username} · ${rv.streak.n} de suite`,
    });
  return out;
}
