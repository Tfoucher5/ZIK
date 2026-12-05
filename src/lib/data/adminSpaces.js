// Admin en 9 espaces (vague 2, maquette admin validée le 05/12/2026) : une
// question chacun. Les pages d'un espace s'affichent en onglets en haut.
export const ADMIN_SPACES = [
  {
    id: "cockpit",
    label: "Cockpit",
    group: "Piloter",
    question: "Est-ce que ZIK tient sa promesse cette semaine ?",
    pages: [["/admin", "Accueil"]],
  },
  {
    id: "direct",
    label: "En direct",
    group: "Piloter",
    question: "Qu'est-ce qui tourne, quelqu'un a besoin d'aide ?",
    pages: [
      ["/admin/salons", "Soirées"],
      ["/admin/coeur", "Cœur"],
      ["/admin/appels", "Appels"],
      ["/admin/live", "Rooms en direct"],
    ],
  },
  {
    id: "comprendre",
    label: "Comprendre",
    group: "Piloter",
    question: "Où les gens se perdent-ils ?",
    pages: [["/admin/chiffres", "Chiffres"]],
  },
  {
    id: "reparer",
    label: "Réparer",
    group: "Travailler",
    question: "Qu'est-ce qui est cassé en soirée ?",
    pages: [
      ["/admin/reparer", "Signalements"],
      ["/admin/reparer/son", "Choisir le son"],
      ["/admin/reparer/videos", "Vidéos à la chaîne"],
    ],
  },
  {
    id: "catalogue",
    label: "Catalogue",
    group: "Travailler",
    question: "Mes titres et playlists sont-ils jouables ?",
    pages: [
      ["/admin/tracks", "Titres"],
      ["/admin/playlists", "Playlists"],
    ],
  },
  {
    id: "jeu",
    label: "Jeu en ligne",
    group: "Travailler",
    question: "Le jeu en ligne tourne-t-il seul ?",
    pages: [
      ["/admin/zikle", "Zikle"],
      ["/admin/rooms", "Rooms"],
      ["/admin/defi", "Défi"],
      ["/admin/cards", "Cartes"],
      ["/admin/achievements", "Succès"],
    ],
  },
  {
    id: "clients",
    label: "Clients",
    group: "Gérer",
    question: "Qui sont nos organisateurs et clients ?",
    pages: [
      ["/admin/users", "Joueurs"],
      ["/admin/argent", "Argent"],
      ["/admin/reports", "Messages"],
      ["/admin/prospection", "Prospection"],
    ],
  },
  {
    id: "technique",
    label: "Technique",
    group: "Gérer",
    question: "Le serveur va-t-il bien ?",
    pages: [
      ["/admin/statut", "Statut"],
      ["/admin/errors", "Erreurs"],
      ["/admin/journal", "Journal"],
    ],
  },
  {
    id: "reglages",
    label: "Réglages",
    group: "Gérer",
    question: "Changer un comportement sans déployer ?",
    pages: [["/admin/reglages", "Réglages"]],
  },
];

export const ADMIN_GROUPS = ["Piloter", "Travailler", "Gérer"];

// Onglets du bas sur téléphone ; le reste passe par Chercher
export const ADMIN_MOBILE = ["cockpit", "direct", "reparer", "catalogue"];
