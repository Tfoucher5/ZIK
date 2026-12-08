import { describe, it, expect } from "vitest";
import { readdirSync } from "node:fs";
import { ADMIN_SPACES, ADMIN_MOBILE } from "../../../data/adminSpaces.js";
import { placeOf, adminPages } from "../spaces.js";

describe("admin en 9 espaces", () => {
  it("9 espaces, 4 onglets mobiles connus", () => {
    expect(ADMIN_SPACES).toHaveLength(9);
    for (const id of ADMIN_MOBILE)
      expect(ADMIN_SPACES.some((s) => s.id === id)).toBe(true);
  });

  it("chaque écran de l'admin a son espace (sauf connexion et Chercher)", () => {
    const dirs = readdirSync("src/routes/(admin)/admin", {
      withFileTypes: true,
    })
      .filter(
        (d) =>
          d.isDirectory() &&
          !["connexion", "plus", "__tests__"].includes(d.name),
      )
      .map((d) => `/admin/${d.name}`);
    for (const href of dirs) expect(placeOf(href), href).not.toBeNull();
  });

  it("la page la plus précise gagne, sous-pages comprises", () => {
    expect(placeOf("/admin")).toMatchObject({ href: "/admin" });
    expect(placeOf("/admin/reparer/videos").label).toBe("Vidéos à la chaîne");
    expect(placeOf("/admin/reparer").label).toBe("Signalements");
    expect(placeOf("/admin/users/123").space.id).toBe("clients");
    expect(placeOf("/admin/playlists/abc").space.id).toBe("catalogue");
    // Un préfixe de nom n'est pas une sous-page
    expect(placeOf("/admin/tracksXYZ")).toBeNull();
    expect(placeOf("/admin/plus")).toBeNull();
  });

  it("pages proposées dans Chercher avec leur espace", () => {
    expect(adminPages).toContainEqual({
      href: "/admin/coeur",
      label: "En direct › Cœur",
      space: "En direct",
    });
    expect(adminPages).toContainEqual({
      href: "/admin/reglages",
      label: "Réglages",
      space: "Réglages",
    });
  });
});
