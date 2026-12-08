import { getAdminClient } from "../../config.js";
import { callWindow } from "../../../shared/admin/dossier.js";

// Lecture des dossiers d'appel pour Admin › Appels

const PAGE = 1000;
const MAX_EVENTS = 5000;
const COLS =
  "id, salon_id, salon_code, pro, message, requested_at, answered_at, salon_closed_at, status, draft, handled_at";

const ms = (iso) => (iso ? Date.parse(iso) : null);
const calls = () => getAdminClient().schema("salon").from("calls");
const events = () => getAdminClient().schema("salon").from("events");

function toCall(r) {
  return {
    id: r.id,
    salonId: r.salon_id,
    code: r.salon_code,
    pro: r.pro,
    message: r.message,
    requestedAt: ms(r.requested_at),
    answeredAt: ms(r.answered_at),
    closedAt: ms(r.salon_closed_at),
    status: r.status,
    draft: r.draft,
    handledAt: ms(r.handled_at),
  };
}

export async function listCalls() {
  const { data, error } = await calls()
    .select(COLS)
    .order("requested_at", { ascending: false })
    .limit(300);
  if (error) throw new Error(error.message);
  return data.map(toCall);
}

// Le journal d'un salon, par pages : l'API rend 1000 lignes au plus.
// Au-delà de MAX_EVENTS, le dossier le dit (truncated).
async function salonEvents(salonId, window = null) {
  const out = [];
  let truncated = false;
  for (let start = 0; ; start += PAGE) {
    if (start >= MAX_EVENTS) {
      truncated = true;
      break;
    }
    let q = events()
      .select("seq, at, type, text, data")
      .eq("salon_id", salonId);
    if (window)
      q = q
        .gte("at", new Date(window.from).toISOString())
        .lte("at", new Date(window.to).toISOString());
    const { data, error } = await q
      .order("seq")
      .order("id")
      .range(start, start + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return {
    events: out.map(({ at, ...e }) => ({ ...e, t: ms(at) })),
    truncated,
  };
}

export async function loadDossier(id) {
  const { data, error } = await calls().select(COLS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const call = toCall(data);
  return { call, ...(await salonEvents(call.salonId, callWindow(call))) };
}

async function update(id, patch) {
  const { data, error } = await calls().update(patch).eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Dossier introuvable.");
}

export const saveDraft = (id, draft) =>
  update(id, { draft: draft.slice(0, 4000) || null });

export const setCallStatus = (id, status) =>
  update(id, {
    status,
    handled_at: status === "classe" ? new Date().toISOString() : null,
  });

// Pour un test de régression : pseudos remplacés (J1, J2…), sans texte libre
// (chat, notes, message, brouillon), qui resteraient dans le dépôt
function anonymize(events) {
  const alias = new Map();
  const anon = (p) => {
    if (!alias.has(p)) alias.set(p, `J${alias.size + 1}`);
    return alias.get(p);
  };
  const scrub = (data) => {
    const out = { ...data };
    if (out.pseudo) out.pseudo = anon(out.pseudo);
    if (out.premier) out.premier = anon(out.premier);
    if (out.podium) out.podium = out.podium.map(([p, s]) => [anon(p), s]);
    return out;
  };
  return events.map((e) => ({ ...e, text: null, data: scrub(e.data) }));
}

export async function exportDossier(id) {
  const dossier = await loadDossier(id);
  if (!dossier) return null;
  return {
    call: { ...dossier.call, message: undefined, draft: undefined },
    truncated: dossier.truncated,
    events: anonymize(dossier.events),
  };
}

/** Tout le journal d'un salon (/admin/coeur), anonymisé de la même façon. */
export async function exportSalon(salonId, code) {
  const { events: rows, truncated } = await salonEvents(salonId);
  return { salon: code, truncated, events: anonymize(rows) };
}

/**
 * Appels sans réponse ni classement, pour « À faire ». Un salon encore ouvert
 * est déjà compté par « salon qui appelle » : seulement les soirées finies
 * (ou sans fermeture notée depuis 12 h).
 */
export async function unansweredCount(now = Date.now()) {
  const old = new Date(now - 12 * 3_600_000).toISOString();
  const { count, error } = await calls()
    .select("id", { count: "exact", head: true })
    .eq("status", "a_traiter")
    .is("answered_at", null)
    .or(`salon_closed_at.not.is.null,requested_at.lt.${old}`);
  if (error) throw new Error(error.message);
  return count ?? 0;
}
