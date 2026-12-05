import { getAdminClient } from "../../config.js";
import { BEFORE_MS } from "../../../shared/admin/dossier.js";

// Lecture des dossiers d'appel pour Admin › Appels

const PAGE = 1000;
const MAX_EVENTS = 5000;
const CLOSE_FALLBACK_MS = 12 * 60 * 60 * 1000;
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

// Tout le journal du salon (la frise couvre la soirée), le fil ne garde
// ensuite que la fenêtre du dossier. Par pages : l'API rend 1000 lignes au plus.
async function salonEvents(salonId) {
  const out = [];
  for (let from = 0; from < MAX_EVENTS; from += PAGE) {
    const { data, error } = await events()
      .select("seq, at, type, text, data")
      .eq("salon_id", salonId)
      .order("seq")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...data);
    if (data.length < PAGE) break;
  }
  return out.map(({ at, ...e }) => ({ ...e, t: ms(at) }));
}

export function callWindow(call) {
  return {
    from: call.requestedAt - BEFORE_MS,
    to: call.closedAt ?? call.requestedAt + CLOSE_FALLBACK_MS,
  };
}

export async function loadDossier(id) {
  const { data, error } = await calls().select(COLS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const call = toCall(data);
  return { call, events: await salonEvents(call.salonId) };
}

export async function saveDraft(id, draft) {
  const { error } = await calls()
    .update({ draft: draft.slice(0, 4000) || null })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

export async function setCallStatus(id, status) {
  const { error } = await calls()
    .update({
      status,
      handled_at: status === "classe" ? new Date().toISOString() : null,
    })
    .eq("id", id);
  if (error) throw new Error(error.message);
}

/** Appels sans réponse ni classement, pour le badge de l'admin. */
export async function unansweredCount() {
  const { count, error } = await calls()
    .select("id", { count: "exact", head: true })
    .eq("status", "a_traiter")
    .is("answered_at", null);
  if (error) throw new Error(error.message);
  return count ?? 0;
}
