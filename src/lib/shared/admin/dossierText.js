// @ts-check
// Textes tirés d'un dossier d'appel : brouillon de réponse au client (relu et
// envoyé par l'admin lui-même) et commande /incident.

const when = (ms) =>
  new Date(ms).toLocaleString("fr-FR", {
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });

// Seuls les faits sur la soirée, sans nom de code interne
const CLIENT = new Set(["écrans", "réseau"]);

export function draftReply(call, facts, completion) {
  const seen = facts
    .filter((f) => CLIENT.has(f.tag) && f.tone === "warn")
    .map((f) => `- ${f.text}`);
  const server = facts.some((f) => f.tag === "serveur" && f.tone === "bad");
  const intro = call.answeredAt
    ? `Je reviens vers vous après votre appel de ${when(call.requestedAt)} (salon ${call.code}).`
    : `Nous n'avons pas pu vous répondre pendant votre soirée, désolés (appel de ${when(call.requestedAt)}, salon ${call.code}).`;
  const bilan = [];
  if (seen.length)
    bilan.push(
      `Voici ce que montre le journal de la soirée :\n${seen.join("\n")}`,
    );
  if (server)
    bilan.push("Un souci de notre côté a aussi été noté : nous le corrigeons.");
  if (!seen.length && !server)
    bilan.push(
      completion.ok
        ? "Le journal de la soirée ne montre ni décrochage ni souci de notre côté."
        : "Nous regardons ce qui s'est passé et revenons vers vous.",
    );
  return [
    "Bonjour,",
    "",
    intro,
    ...bilan,
    "",
    "Dites-nous si le problème se reproduit, nous regardons tout de suite.",
    "",
    "L'équipe ZIK",
  ].join("\n");
}

export function incidentCommand(call) {
  const etat = call.answeredAt ? "répondu" : "resté sans réponse";
  return `/incident Salon ${call.code}, appel « Appeler un admin » de ${when(call.requestedAt)} (${etat}). Dossier : Admin › Appels, id ${call.id}.`;
}
