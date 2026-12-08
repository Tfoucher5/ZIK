import { getAdminClient } from "../../config.js";
import { salonJournal, newSalonJournal } from "../../state.js";

// Journal des soirées (salon.events), écrit par lots toutes les 2 s. Plein ou
// base lente, on jette : une soirée n'attend jamais son journal.

const FLUSH_MS = 2000;
export const MAX_QUEUE = 20_000;
const CHUNK = 1000;
const TIMEOUT_MS = 5000;
const DAY_MS = 24 * 60 * 60 * 1000;
const WARN_EVERY_MS = 15 * 60 * 1000;
let lastWarn = 0;

function warn(message) {
  if (Date.now() - lastWarn < WARN_EVERY_MS) return;
  lastWarn = Date.now();
  console.warn("[journal]", message);
}

export function enqueueJournal(row) {
  if (salonJournal.queue.length >= MAX_QUEUE) {
    salonJournal.dropped++;
    warn("file pleine, événements jetés");
    return false;
  }
  salonJournal.queue.push(row);
  return true;
}

async function write(db, rows) {
  let sent = 0;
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
      salonJournal.lastFlushAt = Date.now();
    } catch (e) {
      salonJournal.dropped += lot.length;
      salonJournal.lastError = String(e?.message ?? e).slice(0, 200);
      warn(salonJournal.lastError);
    }
  }
  return sent;
}

/**
 * Envoie la file en base. Une écriture encore en cours : on attend le tour
 * suivant, sauf au SIGTERM (final) où on l'attend puis on envoie le reste.
 */
export async function flushJournal({
  db = () => getAdminClient(),
  final = false,
} = {}) {
  if (salonJournal.flushing) {
    if (!final) return 0;
    await salonJournal.flushing;
  }
  if (!salonJournal.queue.length) return 0;
  const rows = salonJournal.queue.splice(0);
  const run = write(db, rows);
  salonJournal.flushing = run;
  try {
    return await run;
  } finally {
    salonJournal.flushing = null;
  }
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
  lastWarn = 0;
}
