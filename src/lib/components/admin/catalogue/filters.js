// Filtres du catalogue (maquette admin, vague 2) : l'ordre des pilules et le
// message d'une liste vide.
export const CATALOGUE_FILTERS = [
  ["all", "Tous", "total"],
  ["repair", "À réparer", "repair"],
  ["nosound", "Pas de son", "nosound"],
  ["videoonly", "Vidéo seule", "videoonly"],
  ["reported", "Signalés", "reported"],
  ["nocover", "Sans pochette", "nocover"],
  ["noyear", "Sans année", "noyear"],
  ["lowfound", "Peu trouvés", "lowfound"],
];

export const EMPTY = {
  all: "Aucun titre ne correspond.",
  repair: "Rien à réparer. Tout est jouable.",
  nosound: "Aucun titre sans son.",
  videoonly: "Aucun titre en vidéo seule.",
  reported: "Aucun titre signalé. Tout va bien.",
  nocover: "Aucun titre sans pochette.",
  noyear: "Aucun titre sans année.",
  lowfound: "Aucun titre trouvé par moins de 40 % des joueurs.",
};
