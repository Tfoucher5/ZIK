// @ts-check
import { randomUUID } from "node:crypto";
import { enqueueJournal } from "../../services/journal/buffer.js";
import { closeCallsOf } from "../../services/journal/calls.js";
import { now, isoNow } from "./clock.js";

// Ce qui se passe dans un salon. En base (salon.events, par lots) : chaque
// événement numéroté, pour le dossier d'un appel et le rejeu ; journalId et
// journalSeq suivent l'instantané. En mémoire (« _journal », hors instantané) :
// les 30 dernières notes lisibles, pour l'admin qui aide un hôte en direct.
// Jamais de média ni de réponse tapée par un joueur.
const MAX = 30;
// Les derniers événements, pour /admin/coeur (« _journalTail », hors instantané)
export const TAIL = 40;
// Au-delà, un client qui boucle (arrivées, messages) ne remplit plus la base :
// une ligne « journal_sature » par minute, le reste compté
export const BUDGET_PER_MIN = 600;
// Reprise après un crash : les numéros écrits après l'instantané ne sont pas
// connus, on saute plus loin plutôt que d'en réutiliser
export const SEQ_JUMP = 1000;

function allowed(salon, now) {
  const b = salon._journalBudget;
  if (!b || now - b.start >= 60_000) {
    if (b?.over) push(salon, "journal_sature", { jetes: b.over });
    salon._journalBudget = { start: now, n: 1, over: 0 };
    return true;
  }
  if (b.n >= BUDGET_PER_MIN) {
    b.over++;
    return false;
  }
  b.n++;
  return true;
}

function push(salon, type, data, text = null) {
  if (!salon._journalLive) {
    salon._journalLive = true;
    if (salon.journalSeq) salon.journalSeq += SEQ_JUMP;
  }
  salon.journalId ??= randomUUID();
  salon.journalSeq = (salon.journalSeq ?? 0) + 1;
  const row = {
    salon_id: salon.journalId,
    salon_code: salon.code,
    seq: salon.journalSeq,
    at: isoNow(),
    type,
    text: text ? String(text).slice(0, 600) : null,
    data,
  };
  enqueueJournal(row);
  const tail = (salon._journalTail ??= []);
  tail.unshift(row);
  if (tail.length > TAIL) tail.length = TAIL;
}

// Ne lève jamais : le journal ne doit pas couper une manche
export function record(salon, type, data = {}, text = null) {
  if (!salon) return;
  try {
    if (allowed(salon, now())) push(salon, type, data, text);
  } catch (e) {
    console.error("[journal]", e?.message ?? e);
  }
}

export function note(salon, text) {
  record(salon, "note", {}, text);
  const j = (salon._journal ??= []);
  j.unshift({ at: now(), text });
  if (j.length > MAX) j.length = MAX;
}

export function recordRoundEnd(salon, reason, scores) {
  record(salon, "fin_manche", {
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
