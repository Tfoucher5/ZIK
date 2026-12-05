import { redirect } from "@sveltejs/kit";
import { adminLoad } from "#lib/server/middleware/adminActions.js";
import {
  codeOf,
  heartList,
  salonHeart,
} from "#lib/server/socket/salon/heart.js";

// Sans salon demandé : celui qui appelle, sinon le premier ouvert, fixé dans
// l'adresse pour que le rafraîchissement ne bascule jamais sur un autre salon
export const load = adminLoad(async ({ url }) => {
  const salons = heartList();
  const asked = url.searchParams.get("code");
  if (!asked && salons.length)
    throw redirect(307, `/admin/coeur?code=${salons[0].code}`);
  const code = asked ? codeOf(asked) : null;
  const heart = salonHeart(code);
  return { salons, heart, gone: asked && !heart ? (code ?? "?") : null };
});
