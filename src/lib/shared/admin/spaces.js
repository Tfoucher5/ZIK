// @ts-check
import { ADMIN_SPACES } from "../../data/adminSpaces.js";

const under = (path, href) =>
  href === "/admin"
    ? path === "/admin"
    : path === href || path.startsWith(`${href}/`);

/** L'espace et la page d'une adresse : la page la plus précise gagne. */
export function placeOf(path) {
  let best = null;
  for (const space of ADMIN_SPACES)
    for (const [href, label] of space.pages)
      if (under(path, href) && (!best || href.length > best.href.length))
        best = { space, href, label };
  return best;
}

/** Pages de l'admin à proposer dans Chercher, avec leur espace. */
export const adminPages = ADMIN_SPACES.flatMap((space) =>
  space.pages.map(([href, label]) => ({
    href,
    label: label === space.label ? label : `${space.label} › ${label}`,
    space: space.label,
  })),
);
