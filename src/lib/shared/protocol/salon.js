// Contrat de ZIK Soirée entre le serveur et les écrans (TV, régie, téléphones).
// Un nom de message qui n'est pas ici casse la CI (contrat.test.js) au lieu de
// partir dans le vide en soirée.

// À monter quand un message est ajouté, retiré, renommé ou change de forme
// (contrat.test.js ne voit que les noms : la forme, c'est à nous). Une TV ou
// une régie restée sur l'ancienne version se recharge alors à son arrivée si
// la soirée est à l'accueil et qu'elle n'est pas en plein écran
// (components/salon/relance/perime.js). Avant le premier passage à 2 : vérifier
// en vrai le son de la TV après un rechargement sans geste.
export const PROTOCOL = 1;

// Écrans → serveur, chacun traité par un handler safe()
export const COMMANDS = Object.freeze([
  // arrivée
  "salon_join_host",
  "salon_join_control",
  "salon_join_player",
  "salon_reclaim_request",
  "salon_reclaim_answer",
  "salon_queue_leave",
  // partie
  "salon_start",
  "salon_music_ready",
  "salon_video_failed",
  "salon_submit_guess",
  "salon_submit_choice",
  "salon_buzz",
  "salon_buzz_judge",
  "salon_reveal",
  "salon_next_round",
  "salon_pause",
  "salon_resume",
  "salon_end_game",
  "salon_restart",
  "salon_encore",
  "salon_intermission",
  "salon_finale",
  "salon_adjust_score",
  // réglages et régie
  "salon_update_settings",
  "salon_pick_team",
  "salon_set_player_team",
  "salon_rename_team",
  "salon_kick",
  "salon_volume",
  "salon_tv_volume",
  "salon_tv_sound",
  "salon_qr_big",
  "salon_report_video",
  // fin de soirée
  "salon_close",
  "salon_evening_close",
  "salon_reset_night",
  // aide
  "salon_support_call",
  "salon_support_send",
]);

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
