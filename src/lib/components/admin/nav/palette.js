import { adminPages } from "../../../shared/admin/spaces.js";
import { rankedSearch } from "../../../shared/fuzzy.js";

// Chercher (Ctrl+K) : résultats groupés, dans l'ordre de la maquette.
const findPage = rankedSearch(adminPages, ["label", "space"]);
const RECENT_MAX = 5;

const enc = encodeURIComponent;

/** Groupes à afficher pour une recherche et la réponse du serveur. */
export function paletteGroups(query, remote) {
  const r = remote ?? {};
  const groups = [
    [
      "Soirée",
      r.salon
        ? [
            {
              label: `Soirée ${r.salon.code}`,
              sub: "En cours, ouvrir son cœur",
              href: `/admin/coeur?code=${enc(r.salon.code)}`,
            },
          ]
        : [],
    ],
    [
      "Titres",
      (r.tracks ?? []).map((t) => ({
        label: `${t.title} · ${t.artist}`,
        sub: t.year ? String(t.year) : "",
        href: `/admin/tracks?q=${enc(t.title)}&open=${enc(t.id)}`,
      })),
    ],
    [
      "Playlists",
      (r.playlists ?? []).map((p) => ({
        label: p.name,
        sub: `${p.track_count ?? 0} titres${p.is_official ? " · officielle" : ""}`,
        href: `/admin/playlists/${enc(p.id)}`,
      })),
    ],
    [
      "Joueurs",
      (r.players ?? []).map((p) => ({
        label: p.username,
        sub: "Compte joueur",
        href: `/admin/users/${enc(p.id)}`,
      })),
    ],
    [
      "Pages",
      findPage(query, 4).map((p) => ({
        label: p.label,
        sub: "",
        href: p.href,
      })),
    ],
  ];
  return groups
    .filter(([, items]) => items.length)
    .map(([title, items]) => ({ title, items }));
}

/** Dernières fiches ouvertes, la plus récente en tête, sans doublon. */
export function remember(list, item) {
  const { label, sub, href } = item;
  return [{ label, sub, href }, ...list.filter((i) => i.href !== href)].slice(
    0,
    RECENT_MAX,
  );
}

export function readRecent(storage) {
  try {
    const list = JSON.parse(storage?.getItem("zik_admin_recent") ?? "[]");
    return Array.isArray(list)
      ? list.filter(
          (i) => typeof i?.href === "string" && i.href.startsWith("/admin"),
        )
      : [];
  } catch {
    return [];
  }
}
