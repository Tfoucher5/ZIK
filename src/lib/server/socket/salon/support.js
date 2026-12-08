// @ts-check
import { salonRooms, getIO } from "../../state.js";
import { alertAdminsSafe } from "../../services/admin/alerts.js";
import { optional, safe, str } from "../safe.js";
import { adminSalon } from "./players.js";
import { record } from "./journal.js";
import { randomUUID } from "node:crypto";
import { markCallAnswered, openCall } from "../../services/journal/calls.js";
import { now } from "./clock.js";

// Chat en direct entre l'organisateur d'un salon (régie ou écran TV) et
// l'admin. Chaque appel ouvre un dossier (salon.calls) et tout l'échange va
// dans le journal du salon : sans réponse pendant la soirée, on enquête après.

export const SUPPORT_MAX_MESSAGES = 100;
const MAX_LENGTH = 500;
const CALL_ALERT_THROTTLE = 2 * 60 * 1000;

function cleanText(text) {
  return String(text ?? "")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .trim()
    .slice(0, MAX_LENGTH);
}

function salonOf(code) {
  const salon = code && salonRooms[code];
  if (!salon) throw new Error("Ce salon n'est plus en cours.");
  return salon;
}

function thread(salon) {
  return (salon.support ??= {
    open: false,
    requestedAt: null,
    closedAt: null,
    adminJoined: false,
    seq: 0,
    messages: [],
  });
}

/** Ce que voient la régie, l'écran TV et l'admin. null : aucun échange. */
export function supportView(salon) {
  const s = salon?.support;
  if (!s) return null;
  return {
    open: s.open,
    requestedAt: s.requestedAt,
    closedAt: s.closedAt,
    adminJoined: s.adminJoined,
    messages: s.messages,
  };
}

function broadcast(salon) {
  getIO()
    ?.to([`salon:screens:${salon.code}`, `salon:ctrl:${salon.code}`])
    .emit("salon_support", supportView(salon));
}

function push(salon, from, text) {
  const s = thread(salon);
  s.messages.push({ id: ++s.seq, from, text, at: now() });
  record(salon, "aide_message", { from }, text);
  if (s.messages.length > SUPPORT_MAX_MESSAGES)
    s.messages.splice(0, s.messages.length - SUPPORT_MAX_MESSAGES);
}

function newCall(salon, s, message) {
  s.requestedAt = now();
  s.callId = randomUUID();
  record(salon, "appel", { callId: s.callId });
  // Admin déjà dans le chat : l'appel a sa réponse
  const answeredAt = s.adminJoined ? s.requestedAt : null;
  openCall({ id: s.callId, salon, message, at: s.requestedAt, answeredAt });
}

/** L'organisateur appelle un admin, avec un message facultatif. */
export function callSupport(code, text) {
  const salon = salonOf(code);
  const s = thread(salon);
  const message = cleanText(text);
  if (!s.open) {
    s.open = true;
    s.closedAt = null;
    s.adminJoined = false;
    newCall(salon, s, message);
  } else if (!s.requestedAt) newCall(salon, s, message);
  if (message) push(salon, "host", message);
  alertAdminsSafe(
    "admin_salons",
    {
      title: `Salon ${code} : un organisateur appelle un admin`,
      body: message.slice(0, 140) || "Pas de message : ouvre le chat du salon.",
      url: `/admin/salons?code=${code}`,
      tag: `call:${code}`,
    },
    { throttleMs: CALL_ALERT_THROTTLE },
  );
  broadcast(salon);
  return supportView(salon);
}

/** Un message dans le chat. L'admin qui écrit ouvre l'échange. */
export function sendSupportMessage(code, from, text) {
  const salon = salonOf(code);
  const message = cleanText(text);
  if (!message) throw new Error("Le message est vide.");
  const s = thread(salon);
  if (from === "admin") {
    s.open = true;
    s.closedAt = null;
    adminArrived(salon, s);
  } else if (!s.open) return callSupport(code, message);
  push(salon, from, message);
  broadcast(salon);
  return supportView(salon);
}

function adminArrived(salon, s) {
  if (s.adminJoined) return;
  s.adminJoined = true;
  record(salon, "admin_arrive");
  if (s.callId && s.requestedAt) markCallAnswered(s.callId);
}

/** L'admin a ouvert la fiche : l'organisateur voit qu'il est là. */
export function markAdminJoined(code) {
  const s = salonRooms[code]?.support;
  if (!s?.open || s.adminJoined) return;
  adminArrived(salonRooms[code], s);
  broadcast(salonRooms[code]);
}

export function closeSupport(code) {
  const salon = salonOf(code);
  const s = salon.support;
  if (!s?.open) throw new Error("Aucune demande en cours sur ce salon.");
  s.open = false;
  s.closedAt = now();
  record(salon, "aide_fermee");
  broadcast(salon);
}

/** Demandes d'aide en attente, pour les badges de l'admin. */
export function openSupportCount() {
  return Object.values(salonRooms).filter(
    (s) => s.support?.open && s.support.requestedAt,
  ).length;
}

export function registerSupport(socket) {
  const salonCode = () => adminSalon(socket)?.code ?? null;
  const reply = (ack, run) => {
    let res;
    try {
      res = { ok: true, support: run() };
    } catch (e) {
      res = { ok: false, error: e.message };
    }
    if (typeof ack === "function") ack(res);
  };

  safe(
    socket,
    "salon_support_call",
    { message: optional(str(2000)) },
    ({ message }, ack) => reply(ack, () => callSupport(salonCode(), message)),
  );
  safe(socket, "salon_support_send", { text: str(2000) }, ({ text }, ack) =>
    reply(ack, () => sendSupportMessage(salonCode(), "host", text)),
  );
}
