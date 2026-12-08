import { getAdminClient } from "../../config.js";

// Dossiers d'appel (salon.calls) : un par « Appeler un admin ». Écritures sans
// attente : une base lente ne retarde jamais le chat d'aide de la soirée.

const calls = () => getAdminClient().schema("salon").from("calls");

function run(label, query) {
  return Promise.resolve()
    .then(query)
    .then(({ error } = {}) => {
      if (error) throw new Error(error.message);
    })
    .catch((e) => console.error(`[appels] ${label} :`, e?.message ?? e));
}

export function openCall({ id, salon, message, at, answeredAt = null }) {
  return run("ouverture", () =>
    calls().insert({
      id,
      salon_id: salon.journalId,
      salon_code: salon.code,
      host_user_id: salon.hostUserId ?? null,
      pro: !!salon.pro,
      message: message || null,
      requested_at: new Date(at).toISOString(),
      answered_at: answeredAt ? new Date(answeredAt).toISOString() : null,
    }),
  );
}

export function markCallAnswered(id, at = Date.now()) {
  return run("réponse", () =>
    calls()
      .update({ answered_at: new Date(at).toISOString() })
      .eq("id", id)
      .is("answered_at", null),
  );
}

// Le salon ferme : la fenêtre du dossier s'arrête là
export function closeCallsOf(salonId, at = Date.now()) {
  return run("fermeture", () =>
    calls()
      .update({ salon_closed_at: new Date(at).toISOString() })
      .eq("salon_id", salonId)
      .is("salon_closed_at", null),
  );
}
