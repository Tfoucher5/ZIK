// @ts-check
// Équipes du mode salon. Le score d'une équipe est la moyenne de ses membres :
// une équipe de six ne bat pas une équipe de deux juste parce qu'elle est plus
// nombreuse (soirées de camping, bars : les tables n'ont jamais la même taille).

// Garde-fou contre une valeur absurde envoyée à la main, pas une limite produit
export const MAX_TEAMS = 100;
const DEFAULT_NAMES = [
  "Rouge",
  "Bleue",
  "Jaune",
  "Verte",
  "Violette",
  "Orange",
  "Turquoise",
  "Blanche",
  "Lime",
  "Marine",
  "Corail",
  "Lilas",
  "Or",
  "Menthe",
  "Rose",
  "Grise",
];

/**
 * Construit la liste des équipes.
 *
 * `existantes` permet de conserver les noms déjà personnalisés : changer le
 * nombre d'équipes effaçait sinon tout ce que l'hôte avait saisi, puisque la
 * liste était reconstruite depuis les noms par défaut.
 */
export function makeTeams(count, existantes = null) {
  const n = Math.min(Math.max(Number(count) || 0, 0), MAX_TEAMS);
  if (n < 2) return null;
  const connues = new Map((existantes ?? []).map((t) => [t.id, t.name]));
  return Array.from({ length: n }, (_, id) => ({
    id,
    name: connues.get(id) ?? DEFAULT_NAMES[id] ?? `Équipe ${id + 1}`,
  }));
}

// Texte libre sûr pour l'instantané (jsonb refuse \u0000 et les demi-paires) :
// sans caractère de contrôle, espaces réduits, coupé par point de code. Le
// ZWJ (\p{Cf}) reste pour les emoji composés.
function cleanText(v, max) {
  const t = v
    .slice(0, 200)
    .toWellFormed()
    .replace(/\p{Cc}/gu, " ");
  return [...t.replace(/\s+/g, " ").trim()].slice(0, max).join("").trim();
}

export function cleanTeamName(name) {
  return cleanText(String(name ?? ""), 24);
}

// Nom de la soirée, dessiné sur la story des téléphones : texte seul, 30 signes, null si vide
export function cleanTitle(title) {
  if (typeof title !== "string") return null;
  return cleanText(title, 30) || null;
}

// Répartition à tour de rôle, dans l'ordre d'arrivée

export function teamStandings(teams, players) {
  if (!teams) return null;
  return teams
    .map((t) => {
      const members = players.filter((p) => p.team === t.id);
      const total = members.reduce((s, p) => s + p.score, 0);
      return {
        id: t.id,
        name: t.name,
        members: members.map((p) => p.username),
        total,
        score: members.length ? Math.round(total / members.length) : 0,
      };
    })
    .sort((a, b) => b.score - a.score || b.total - a.total);
}
