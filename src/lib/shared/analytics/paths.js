// @ts-check
// Pages à paramètre (codes, pseudos, identifiants) : le chemin garde le
// paramètre en crochets, jamais sa valeur. Tenu à jour par
// shared/__tests__/analytics.test.js.
export const DYNAMIC_ROUTES = [
  "/admin/playlists/[id]",
  "/admin/users/[id]",
  "/admin/zikle/[date]",
  "/blind-test/artiste/[slug]",
  "/blind-test/[theme]",
  "/carte/[number]",
  "/collection/[username]",
  "/defi/archives/[weekStart]",
  "/results/[id]",
  "/room/[code]",
  "/user/[username]",
  "/zikle/archives/[date]",
];
const DYNAMIC = DYNAMIC_ROUTES.map((r) => r.split("/"));
// Pages fixes qui ressemblent à une page à paramètre
const STATIC = new Set(["/admin/zikle/pool", "/blind-test/artistes"]);
const SEGMENT = /^([a-z][a-z-]{0,39}|\[\w{1,30}\])$/;

/**
 * Chemin ou id de route SvelteKit → chemin sans groupes, sans requête et sans
 * valeur de paramètre. Un morceau inconnu qui pourrait porter une donnée
 * (chiffres, majuscules, accents) devient « [x] ».
 */
export function normalizePath(raw) {
  if (typeof raw !== "string" || !raw.startsWith("/")) return null;
  const path =
    raw
      .split(/[?#]/)[0]
      .replace(/\/\([^/)]*\)/g, "")
      .replace(/\/+$/, "") || "/";
  if (path === "/" || STATIC.has(path)) return path;
  const segs = path.split("/");
  const route = DYNAMIC.find(
    (r) =>
      r.length === segs.length &&
      r.every((s, i) => s === segs[i] || s.startsWith("[")),
  );
  if (route) return route.join("/");
  return segs
    .map((s, i) => (i === 0 || SEGMENT.test(s) ? s : "[x]"))
    .join("/")
    .slice(0, 120);
}
