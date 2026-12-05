// @ts-check
// Son d'un titre pour ZIK Soirée, comme le salon le trouve : signalé d'abord,
// puis extrait Deezer, puis vidéo (épinglée ou mémorisée), sinon rien.
export function soundOf(t) {
  if (t.open_issues > 0) return "reported";
  if (t.preview_url || t.deezer_id) return "ok";
  return t.youtube_id || t.video_cache_id ? "video" : "none";
}
