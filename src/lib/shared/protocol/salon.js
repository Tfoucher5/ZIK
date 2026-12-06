// @ts-check
// Contrat de ZIK Soirée entre le serveur et les écrans (TV, régie, téléphones).
// Un nom de message qui n'est pas ici casse la CI (contrat.test.js) au lieu de
// partir dans le vide en soirée.

// À monter quand un message est ajouté, retiré, renommé ou change de forme
// (contrat.test.js ne voit que les noms : la forme, c'est à nous). Une TV ou
// une régie restée sur l'ancienne version se recharge alors à son arrivée si
// la soirée est à l'accueil et qu'elle n'est pas en plein écran
// (components/salon/relance/perime.js). Passage à 2 : le son de la TV après ce
// rechargement sans geste se vérifie en recette, avant la mise en prod.
// 2 : les commandes des écrans portent un cmdId et sont renvoyées
// (components/salon/commande.js), seulement face à un serveur qui l'annonce
export const PROTOCOL = 2;

// Écrans → serveur, chacun traité par un handler safe(), avec qui a le droit
// de l'envoyer : « public » avant d'avoir une place, « player » un téléphone
// joueur du salon, « admin » la TV ou la régie (clé de régie, adminSalon).
// roles.test.js envoie chaque commande depuis un rôle qui n'y a pas droit et
// vérifie que le salon n'a pas bougé.
export const ROLES = Object.freeze({
  // arrivée
  salon_join_host: "public",
  salon_join_control: "public",
  salon_join_player: "public",
  salon_reclaim_request: "public",
  salon_reclaim_answer: "admin",
  salon_queue_leave: "public",
  // partie
  salon_start: "admin",
  salon_music_ready: "admin",
  salon_video_failed: "admin",
  salon_submit_guess: "player",
  salon_submit_choice: "player",
  salon_buzz: "player",
  salon_buzz_judge: "admin",
  salon_reveal: "admin",
  salon_next_round: "admin",
  salon_pause: "admin",
  salon_resume: "admin",
  salon_end_game: "admin",
  salon_restart: "admin",
  salon_encore: "player",
  salon_intermission: "admin",
  salon_finale: "admin",
  salon_adjust_score: "admin",
  // réglages et régie
  salon_update_settings: "admin",
  salon_pick_team: "player",
  salon_set_player_team: "admin",
  salon_rename_team: "admin",
  salon_kick: "admin",
  salon_volume: "admin",
  salon_tv_volume: "admin",
  salon_tv_sound: "admin",
  salon_qr_big: "admin",
  salon_report_video: "admin",
  // fin de soirée
  salon_close: "admin",
  salon_evening_close: "admin",
  salon_reset_night: "admin",
  // aide
  salon_support_call: "admin",
  salon_support_send: "admin",
});
export const COMMANDS = Object.freeze(Object.keys(ROLES));

// Serveur → écrans
export const EVENTS = Object.freeze([
  // arrivée
  "salon_host_joined",
  "salon_control_joined",
  "salon_joined",
  "salon_name_taken",
  "salon_waiting",
  "salon_queue",
  "salon_reclaims",
  "salon_reclaim_ok",
  "salon_replaced",
  "salon_kicked",
  "salon_error",
  "salon_notice",
  "salon_screens",
  "salon_roster",
  // partie
  "salon_game_starting",
  "salon_countdown",
  "salon_media_check",
  "salon_next_video",
  "salon_use_audio",
  "salon_video_outage",
  "salon_round_start",
  "salon_timer_started",
  "salon_timer_update",
  "salon_player_answered",
  "salon_buzzed",
  "salon_buzz_result",
  "salon_feedback",
  "salon_scores_update",
  "salon_round_end",
  "salon_paused",
  "salon_restored",
  "salon_game_over",
  "salon_restarted",
  "salon_short",
  // réglages et régie
  "salon_settings",
  "salon_controls",
  "salon_playlists_changed",
  "salon_volume",
  "salon_tv_sound",
  "salon_pro",
  "salon_pro_required",
  "salon_night",
  "salon_evening",
  "salon_invite",
  // fin et aide
  "salon_closed",
  "salon_server_restart",
  "salon_support",
]);
