// @ts-check
import {
  createIndex,
  createMatcher,
  levenshtein,
  normalize,
  search,
} from "fuzzy-toolkit";

// Couche unique autour de fuzzy-toolkit, côté serveur comme côté navigateur.
// Les scores vont de 0 à 100.
const matcher = createMatcher({});
const partialMatcher = createMatcher({ partial: true });

export const similarity = (a, b) => matcher.similarity(a, b);
export const partialSimilarity = (a, b) => partialMatcher.similarity(a, b);
// Distance brute, sans normalisation
export { levenshtein };

// Index des réponses présentes dans le texte, en entier ou en passage
export const findParts = (text, answers) =>
  matcher.checkAll(text, { ...answers }).found.map(Number);

// Filtre de champ de recherche : garde l'ordre de la liste, accepte les
// fautes de frappe et les mots dans le désordre, sans perdre les recherches
// au milieu d'un mot (« ola » trouve « Tiakola »).
export function fuzzyFilter(items, query, keys) {
  const q = normalize(query || "");
  if (!q) return items;
  const texts = items.map((item) =>
    normalize(
      keys
        .map((k) => (typeof k === "function" ? k(item) : item[k]) ?? "")
        .join(" "),
    ),
  );
  const hits = new Set(
    // Sigles coupés : « boh » remontait « Bigflo & Oli Dommage »
    search(q, texts, { preset: "search", acronyms: false }).map((h) => h.index),
  );
  return items.filter((_, i) => hits.has(i) || texts[i].includes(q));
}

// Recherche classée, meilleurs résultats d'abord (Ctrl+K de l'admin). L'index
// se construit une fois pour une liste ; les passages au milieu d'un mot
// viennent après les résultats tolérants.
export function rankedSearch(items, keys) {
  const texts = items.map((item) =>
    normalize(keys.map((k) => item[k] ?? "").join(" ")),
  );
  const index = createIndex(texts, { preset: "search", acronyms: false });
  return (query, limit = 5) => {
    const q = normalize(query || "");
    if (!q) return [];
    const hits = new Set(index.search(q, { limit }).map((h) => h.index));
    for (let i = 0; i < texts.length && hits.size < limit; i++)
      if (texts[i].includes(q)) hits.add(i);
    return [...hits].map((i) => items[i]);
  };
}
