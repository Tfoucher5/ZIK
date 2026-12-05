import { randomUUID } from "node:crypto";
import { enqueueJournal } from "../../services/journal/buffer.js";
import { closeCallsOf } from "../../services/journal/calls.js";

// Ce qui se passe dans un salon. En base (salon.events, par lots) : chaque
// événement numéroté, pour le dossier d'un appel et le rejeu ; journalId et
// journalSeq suivent l'instantané. En mémoire (« _journal », hors instantané) :
// les 30 dernières notes lisibles, pour l'admin qui aide un hôte en direct.
// Jamais de média ni de réponse tapée par un joueur.
const MAX = 30;

export function record(salon, type, data = {}, text = null) {
  if (!salon) return;
  salon.journalId ??= randomUUID();
  salon.journalSeq = (salon.journalSeq ?? 0) + 1;
  enqueueJournal({
    salon_id: salon.journalId,
    salon_code: salon.code,
    seq: salon.journalSeq,
    at: new Date().toISOString(),
    type,
    text: text ? String(text).slice(0, 600) : null,
    data,
  });
}

export function note(salon, text) {
  record(salon, "note", {}, text);
  const j = (salon._journal ??= []);
  j.unshift({ at: Date.now(), text });
  if (j.length > MAX) j.length = MAX;
}

export function recordRoundEnd(salon, reason, scores) {
  record(salon, "reponse", {
    manche: salon.game.currentRound,
    raison: reason,
    trouves: scores.filter((p) => p.delta > 0).length,
    premier: salon.game.firstFinder ?? undefined,
  });
}

export function recordGameOver(salon, scores) {
  record(salon, "partie_finie", {
    manches: salon.game.history.length,
    podium: scores.slice(0, 3).map((p) => [p.username, p.score]),
  });
}

export function closeJournal(salon) {
  if (!salon || salon._journalClosed) return;
  salon._journalClosed = true;
  record(salon, "salon_ferme");
  if (salon.support?.callId) closeCallsOf(salon.journalId);
}
