// @ts-check
const STOPS = {
  playing: "arrêté : une manche a commencé",
  deezer: "arrêté : Deezer ne répond pas",
};

// Compte rendu du bouton « Préparer des sons maintenant » (Admin › Réglages)
export function prepSummary(r) {
  if (r.stopped === "busy") return "Une préparation est déjà en cours.";
  if (r.stopped === "empty" && !r.prepared) return "Rien à préparer.";
  const stop = STOPS[r.stopped];
  return `Préparés : ${r.prepared}, avec candidats : ${r.found}${stop ? `, ${stop}` : ""}.`;
}
