import { json } from "@sveltejs/kit";
import { requireAdmin } from "#lib/server/middleware/adminActions.js";
import {
  chooseSound,
  skipSound,
  undoSound,
  freshPreview,
} from "#lib/server/services/admin/soundDesk.js";

const ACTIONS = { choose: chooseSound, skip: skipSound, undo: undoSound };

// Lien frais d'un extrait candidat, demandé à l'écoute
export async function GET({ url, locals }) {
  requireAdmin(locals);
  const preview = await freshPreview(url.searchParams.get("id"));
  return json({ url: preview });
}

export async function POST({ request, locals }) {
  requireAdmin(locals);
  const body = await request.json().catch(() => null);
  const run = Object.hasOwn(ACTIONS, body?.action ?? "")
    ? ACTIONS[body.action]
    : null;
  if (!run) return json({ error: "Action inconnue." }, { status: 400 });
  try {
    const r = await run(locals.adminId, body);
    return json(r, { status: r.error ? 400 : 200 });
  } catch (e) {
    console.error("[son]", e?.message ?? e);
    return json({ error: "Enregistrement impossible." }, { status: 500 });
  }
}
