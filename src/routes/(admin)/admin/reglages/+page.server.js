import {
  adminActions,
  adminLoad,
} from "#lib/server/middleware/adminActions.js";
import { fail } from "@sveltejs/kit";
import { getMaintenance, setMaintenance } from "#lib/server/maintenance.js";
import { publishSalonNotice } from "#lib/server/services/admin/salonNotice.js";
import { getSalonNotice } from "#lib/server/state.js";
import { logAdminAction } from "#lib/server/middleware/auth.js";
import { getAdminClient } from "#lib/server/config.js";
import {
  getVideoSettings,
  clearVideoSettingsCache,
} from "#lib/server/services/music/trackIssues.js";
import { getSources, setSources } from "#lib/server/services/music/sources.js";
import {
  fillDeezerIds,
  remaining as deezerIdsLeft,
} from "#lib/server/services/music/deezerIds.js";
import { prepareSounds } from "#lib/server/services/music/soundPrep.js";
import { broadcastNotification } from "#lib/server/services/notify/notifications.js";
import { ADMIN_ALERTS } from "#lib/server/services/admin/alerts.js";
import {
  ready as pushReady,
  deliver,
} from "#lib/server/services/notify/push.js";

export const actions = adminActions({
  alerts: async ({ request, locals }) => {
    const form = await request.formData();
    const sb = getAdminClient();
    const { data } = await sb
      .from("profiles")
      .select("notif_prefs")
      .eq("id", locals.adminId)
      .maybeSingle();
    const prefs = { ...(data?.notif_prefs ?? {}) };
    for (const key of Object.keys(ADMIN_ALERTS))
      prefs[key] = form.get(key) === "on";
    const { error } = await sb
      .from("profiles")
      .update({ notif_prefs: prefs })
      .eq("id", locals.adminId);
    if (error) return fail(500, { alertsError: error.message });
    return { alertsSaved: true };
  },

  alertTest: async ({ locals }) => {
    if (!pushReady())
      return fail(500, { alertsError: "Clés VAPID absentes du serveur." });
    const { data } = await getAdminClient()
      .schema("social")
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .eq("user_id", locals.adminId);
    if (!data?.length)
      return fail(400, {
        alertsError: "Aucun appareil abonné : active d'abord les alertes ici.",
      });
    const sent = await deliver(data, {
      title: "Test des alertes ZIK",
      body: "Si tu lis ça, les alertes arrivent bien sur cet appareil.",
      url: "/admin",
      tag: `test:${Date.now()}`,
    });
    return { alertTestSent: sent };
  },

  maintenance: async ({ request, locals }) => {
    const form = await request.formData();
    const enabled = form.get("enabled") === "on";
    const message = String(form.get("message") || "").slice(0, 500);
    try {
      await setMaintenance(enabled, message);
    } catch {
      return fail(500, { maintenanceError: "Sauvegarde impossible." });
    }
    await logAdminAction(
      locals.adminId,
      enabled ? "maintenance_on" : "maintenance_off",
      null,
      "site",
      { message },
    );
    return { maintenanceSaved: true };
  },

  notice: async ({ request, locals }) => {
    const form = await request.formData();
    const message = form.get("clear") ? "" : form.get("message");
    try {
      const published = await publishSalonNotice(message);
      await logAdminAction(
        locals.adminId,
        published ? "salon_notice_on" : "salon_notice_off",
        null,
        "site",
        { message: published },
      );
    } catch {
      return fail(500, { noticeError: "Publication impossible." });
    }
    return { noticeSaved: true };
  },

  sources: async ({ request, locals }) => {
    const form = await request.formData();
    try {
      const value = await setSources({
        youtube: form.get("youtube") === "on",
        deezer: form.get("deezer") === "on",
      });
      await logAdminAction(
        locals.adminId,
        "media_sources",
        null,
        "site",
        value,
      );
    } catch (e) {
      console.error("[media_sources]", e.message);
      return fail(500, {
        sourcesError: "Enregistrement impossible, réessaie.",
      });
    }
    return { sourcesSaved: true };
  },

  deezerIds: async ({ locals }) => {
    try {
      const result = await fillDeezerIds();
      await logAdminAction(locals.adminId, "deezer_ids", null, "site", result);
      return { deezerIds: result };
    } catch (e) {
      console.error("[deezer_ids]", e.message);
      return fail(500, { deezerIdsError: "Lot interrompu, réessaie." });
    }
  },

  soundPrep: async ({ locals }) => {
    try {
      const result = await prepareSounds({ force: true });
      await logAdminAction(locals.adminId, "sound_prep", null, "site", result);
      return { soundPrep: result };
    } catch (e) {
      console.error("[son]", e.message);
      return fail(500, {
        soundPrepError: "Préparation interrompue, réessaie.",
      });
    }
  },

  video: async ({ request, locals }) => {
    const form = await request.formData();
    const exclude = String(form.get("exclude") || "")
      .split(",")
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 30);
    const minStart = Math.min(
      Math.max(Number(form.get("minStart")) || 0, 0),
      90,
    );
    const { error } = await getAdminClient()
      .schema("ops")
      .from("site_settings")
      .upsert(
        {
          key: "video_search",
          value: { exclude, minStart },
          updated_at: new Date().toISOString(),
        },
        { onConflict: "key" },
      );
    if (error) return fail(500, { videoError: error.message });
    clearVideoSettingsCache();
    await logAdminAction(locals.adminId, "video_settings", null, "site", {
      exclude,
      minStart,
    });
    return { videoSaved: true };
  },

  broadcast: async ({ request, locals }) => {
    const form = await request.formData();
    const title = String(form.get("title") || "")
      .trim()
      .slice(0, 80);
    const body = String(form.get("body") || "")
      .trim()
      .slice(0, 240);
    const url = String(form.get("url") || "").trim();
    if (!title) return fail(400, { broadcastError: "Il faut un titre." });
    if (url && !/^\/(?!\/)/.test(url))
      return fail(400, {
        broadcastError: "Le lien doit être une page du site, par ex. /salon.",
      });
    try {
      const sent = await broadcastNotification("announcement", {
        title,
        body,
        url: url || null,
      });
      await logAdminAction(locals.adminId, "broadcast", null, "site", {
        title,
        sent,
      });
      return { broadcastSent: sent };
    } catch (e) {
      return fail(500, { broadcastError: e.message });
    }
  },
});

async function chargerPage({ locals }) {
  const sb = getAdminClient();
  const [maintenance, video, sources, deezerLeft, profileRes, devicesRes] =
    await Promise.all([
      getMaintenance(),
      getVideoSettings(),
      getSources(),
      deezerIdsLeft().catch(() => null),
      sb
        .from("profiles")
        .select("notif_prefs")
        .eq("id", locals.adminId)
        .maybeSingle(),
      sb
        .schema("social")
        .from("push_subscriptions")
        .select("user_agent, last_success_at, created_at")
        .eq("user_id", locals.adminId)
        .order("created_at", { ascending: false }),
    ]);
  const prefs = profileRes.data?.notif_prefs ?? {};
  return {
    maintenance,
    notice: getSalonNotice(),
    video,
    sources,
    deezerLeft,
    alerts: {
      ready: pushReady(),
      kinds: Object.entries(ADMIN_ALERTS).map(([key, label]) => ({
        key,
        label,
        on: prefs[key] === true,
      })),
      devices: devicesRes.data ?? [],
    },
  };
}

export const load = adminLoad(chargerPage);
