import { fail } from "@sveltejs/kit";
import {
  adminActions,
  adminLoad,
} from "#lib/server/middleware/adminActions.js";
import { logAdminAction } from "#lib/server/middleware/auth.js";
import {
  listCalls,
  loadDossier,
  saveDraft,
  setCallStatus,
} from "#lib/server/services/journal/dossiers.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const idOf = (v) => (UUID.test(String(v ?? "")) ? String(v) : null);

export const load = adminLoad(async ({ url }) => {
  try {
    const calls = await listCalls();
    const id = idOf(url.searchParams.get("id")) ?? calls[0]?.id ?? null;
    return { calls, dossier: id ? await loadDossier(id) : null, error: null };
  } catch (e) {
    return { calls: [], dossier: null, error: e.message };
  }
});

async function act(request, locals, run, label) {
  const fd = await request.formData();
  const id = idOf(fd.get("id"));
  if (!id) return fail(400, { error: "Dossier introuvable." });
  try {
    await run(id, fd);
  } catch (e) {
    return fail(500, { error: e.message });
  }
  await logAdminAction(locals.adminId, label, id, "salon_call");
  return { ok: true };
}

export const actions = adminActions({
  draft: ({ request, locals }) =>
    act(
      request,
      locals,
      (id, fd) => saveDraft(id, String(fd.get("draft") ?? "").trim()),
      "call_draft",
    ),
  classer: ({ request, locals }) =>
    act(request, locals, (id) => setCallStatus(id, "classe"), "call_close"),
  rouvrir: ({ request, locals }) =>
    act(request, locals, (id) => setCallStatus(id, "a_traiter"), "call_reopen"),
});
