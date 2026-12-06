// @ts-check
// Une ligne du fil autour de l'appel : qui, quoi, et le filtre où elle range.

const WHO = { screen: "TV", control: "Régie", player: "Joueur" };

export const FEED_FILTERS = [
  ["tout", "tout"],
  ["ecrans", "écrans"],
  ["regie", "régie"],
  ["erreurs", "erreurs"],
];

const who = (d) => d?.pseudo ?? WHO[d?.role] ?? "";
// TV et régie : au féminin
const fem = (d) =>
  !d?.pseudo && (d?.role === "screen" || d?.role === "control");

const LINES = {
  ecran_arrive: (e) => ({
    who: who(e.data),
    what: fem(e.data) ? "est arrivée" : "est arrivé",
    cat: "ecrans",
    tone: "info",
  }),
  ecran_parti: (e) => ({
    who: who(e.data),
    what: "a décroché",
    cat: "ecrans",
    tone: "warn",
  }),
  manche: (e) => ({
    who: "Partie",
    what: `manche ${e.data?.manche ?? "?"}`,
    cat: "regie",
  }),
  fin_manche: (e) => ({
    who: "Partie",
    what: `réponse de la manche ${e.data?.manche ?? "?"} (${e.data?.trouves ?? 0} ont trouvé${e.data?.raison ? ` · ${e.data.raison}` : ""})`,
    cat: "regie",
  }),
  partie_finie: (e) => ({
    who: "Partie",
    what: `podium après ${e.data?.manches ?? "?"} manches`,
    cat: "regie",
  }),
  pause: () => ({ who: "Régie", what: "pause", cat: "regie" }),
  reprise: () => ({ who: "Régie", what: "reprise", cat: "regie" }),
  appel: () => ({
    who: "Organisateur",
    what: "appelle un admin",
    cat: "regie",
    tone: "appel",
  }),
  admin_arrive: () => ({
    who: "Admin",
    what: "a ouvert le salon",
    cat: "regie",
    tone: "good",
  }),
  aide_message: (e) => ({
    who: e.data?.from === "admin" ? "Admin" : "Organisateur",
    what: `« ${e.text ?? ""} »`,
    cat: "regie",
  }),
  aide_fermee: () => ({
    who: "Admin",
    what: "a clos la demande",
    cat: "regie",
  }),
  refus: (e) => ({
    who: "Régie",
    what: `${e.data?.handler ?? "?"} refusé hors de sa phase (${e.data?.phase ?? "?"})`,
    cat: "regie",
    tone: "warn",
  }),
  erreur: (e) => ({
    who: "Serveur",
    what: `erreur dans ${e.data?.handler ?? "?"}`,
    cat: "erreurs",
    tone: "bad",
  }),
  journal_sature: (e) => ({
    who: "Serveur",
    what: `journal saturé, ${e.data?.jetes ?? "?"} lignes jetées`,
    cat: "erreurs",
    tone: "bad",
  }),
  salon_ferme: () => ({ who: "Salon", what: "fermé", cat: "regie" }),
  note: (e) => ({
    who: "",
    what: e.text ?? "",
    cat: /panne|injouable/i.test(e.text ?? "") ? "erreurs" : "regie",
  }),
};

export function feedLine(e) {
  const line = LINES[e.type]?.(e) ?? { who: "", what: e.type, cat: "regie" };
  return { tone: "", ...line };
}

export const inFilter = (line, filter) =>
  filter === "tout" || line.cat === filter;
