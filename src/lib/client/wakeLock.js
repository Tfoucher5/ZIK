// Écran de soirée (TV, régie, téléphone) : pas de mise en veille. Le navigateur
// libère le verrou quand l'onglet est caché, `hold()` le reprend au retour.
// Sans l'API (Safari avant 16.4, Firefox ancien) ou si elle refuse, rien.
export function screenLock(nav = globalThis.navigator) {
  let lock = null;
  let pending = null;
  let wanted = false;
  const free = () => {
    const l = lock;
    lock = null;
    l?.release().catch(() => {});
  };
  const take = () => {
    if (!wanted || lock || pending || !nav?.wakeLock) return pending;
    pending = Promise.resolve()
      .then(() => nav.wakeLock.request("screen"))
      .then(
        (l) => {
          lock = l;
          l.addEventListener?.("release", () => {
            if (lock === l) lock = null;
          });
          if (!wanted) free();
        },
        () => {},
      )
      .finally(() => (pending = null));
    return pending;
  };
  return {
    hold: () => {
      wanted = true;
      return take();
    },
    free: () => {
      wanted = false;
      free();
    },
  };
}
