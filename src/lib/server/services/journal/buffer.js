import { getAdminClient } from "../../config.js";
import { salonJournal, newSalonJournal } from "../../state.js";

// Journal des soirées (salon.events), écrit par lots toutes les 2 s. Plein ou
// base lente, on jette : une soirée n'attend jamais son journal.

const FLUSH_MS = 2000;
export const MAX_QUEUE = 20_000;
const CHUNK = 1000;
const TIMEOUT_MS = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function enqueueJournal(row) {
  if (salonJournal.queue.length >= MAX_QUEUE) {
    salonJournal.dropped++;
    return false;
  }
  salonJournal.queue.push(row);
  return true;
}

export async function flushJournal({ db = () => getAdminClient() } = {}) {
  if (salonJournal.flushing || !salonJournal.queue.length) return 0;
  salonJournal.flushing = true;
  const rows = salonJournal.queue.splice(0);
  let sent = 0;
  try {
    for (let i = 0; i < rows.length; i += CHUNK) {
      const lot = rows.slice(i, i + CHUNK);
      try {
        const { error } = await db()
          .schema("salon")
          .rpc("record_journal", { p_rows: lot })
          .abortSignal(AbortSignal.timeout(TIMEOUT_MS));
        if (error) throw new Error(error.message);
        sent += lot.length;
        salonJournal.lastError = null;
      } catch (e) {
        salonJournal.dropped += lot.length;
        salonJournal.lastError = String(e?.message ?? e).slice(0, 200);
      }
    }
  } finally {
    salonJournal.flushing = false;
  }
  return sent;
}

// Purge : journal ordinaire 30 jours, dossiers d'appel 90 jours
export async function purgeJournal(db = () => getAdminClient()) {
  try {
    const { error } = await db().schema("salon").rpc("journal_nightly");
    if (error) throw new Error(error.message);
  } catch (e) {
    console.warn("[journal] purge :", e?.message ?? e);
  }
}

export function startJournal() {
  setInterval(flushJournal, FLUSH_MS).unref?.();
  setTimeout(purgeJournal, 90_000).unref?.();
  setInterval(purgeJournal, DAY_MS).unref?.();
}

export function resetJournal() {
  Object.assign(salonJournal, newSalonJournal());
}
