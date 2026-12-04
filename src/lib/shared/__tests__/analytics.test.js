import { describe, it, expect } from "vitest";
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { DYNAMIC_ROUTES, normalizePath } from "../analytics/paths.js";
import { EVENTS, cleanEvent } from "../analytics/events.js";

// Id de chaque page du site (+page.svelte), groupes retirés
function pageRoutes(dir = "src/routes", base = "") {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (!statSync(path).isDirectory())
      return name === "+page.svelte" ? [base || "/"] : [];
    if (name === "__tests__") return [];
    const seg = /^\(.*\)$/.test(name) ? "" : `/${name}`;
    return pageRoutes(path, base + seg);
  });
}

describe("chemins normalisés", () => {
  it("chaque page du site garde son id de route, paramètres en crochets", () => {
    const routes = pageRoutes();
    expect(routes.length).toBeGreaterThan(50);
    for (const r of routes) expect(normalizePath(r)).toBe(r);
  });

  it("chaque page à paramètre est connue : sa valeur ne passe jamais", () => {
    const dynamiques = pageRoutes().filter((r) => r.includes("["));
    expect(dynamiques.sort()).toEqual([...DYNAMIC_ROUTES].sort());
  });

  it("une valeur de paramètre devient le nom du paramètre", () => {
    expect(normalizePath("/user/Theo_93")).toBe("/user/[username]");
    expect(normalizePath("/room/ABC123")).toBe("/room/[code]");
    expect(normalizePath("/results/9f8e7d6c-aaaa-4bbb-8ccc-123456789abc")).toBe(
      "/results/[id]",
    );
    expect(normalizePath("/blind-test/annees-80")).toBe("/blind-test/[theme]");
    expect(normalizePath("/blind-test/artistes")).toBe("/blind-test/artistes");
    expect(normalizePath("/admin/zikle/2026-12-04")).toBe(
      "/admin/zikle/[date]",
    );
    expect(normalizePath("/admin/zikle/pool")).toBe("/admin/zikle/pool");
  });

  it("requête, ancre, groupes et barre finale retirés", () => {
    expect(normalizePath("/salon/play?code=ABC123&pseudo=Theo")).toBe(
      "/salon/play",
    );
    expect(normalizePath("/pro#offres")).toBe("/pro");
    expect(normalizePath("/(site)/(v2)/soiree")).toBe("/soiree");
    expect(normalizePath("/(site)/(v2)")).toBe("/");
    expect(normalizePath("/salon/")).toBe("/salon");
  });

  it("adresse inconnue : tout morceau qui pourrait porter une donnée masqué", () => {
    expect(normalizePath("/wp-admin/ABC123/x.php")).toBe("/wp-admin/[x]/[x]");
    expect(normalizePath("/salon/play/0612345678")).toBe("/salon/play/[x]");
    expect(normalizePath("/défi")).toBe("/[x]");
    expect(normalizePath(`/${"a".repeat(300)}`)).toBe("/[x]");
    expect(normalizePath("/a/".repeat(100)).length).toBeLessThanOrEqual(120);
  });

  it("pas un chemin : null", () => {
    for (const v of [null, undefined, 42, {}, "", "salon", "https://x.fr/"])
      expect(normalizePath(v)).toBeNull();
  });
});

describe("liste fermée des événements", () => {
  it("noms au format de la base, types connus", () => {
    for (const [name, def] of Object.entries(EVENTS)) {
      expect(name).toMatch(/^[a-z][a-z0-9_]{1,39}$/);
      for (const type of Object.values(def.props ?? {}))
        expect(["ms", "n", "oui", "mot", "route"]).toContain(type);
    }
  });

  it("le navigateur n'envoie pas un événement réservé au serveur", () => {
    expect(cleanEvent("paiement_ok", { offre: "night" })).toEqual({
      offre: "night",
    });
    expect(
      cleanEvent("paiement_ok", { offre: "night" }, { client: true }),
    ).toBeNull();
    expect(cleanEvent("page_vue", null, { client: true })).toEqual({});
  });

  it("valeurs bornées", () => {
    const ms = (v) => cleanEvent("page_quittee", { ms: v }).ms;
    expect(ms(1500)).toBe(1500);
    for (const v of [-1, 1.5, "10", 86_400_001, Infinity])
      expect(ms(v)).toBeUndefined();
    const mot = (v) => cleanEvent("clic_cta", { nom: v }).nom;
    expect(mot("creer_soiree")).toBe("creer_soiree");
    for (const v of ["Créer", "a b", "x".repeat(41), "<script>", ""])
      expect(mot(v)).toBeUndefined();
    expect(cleanEvent("joueur_entre", { retard: 1 })).toEqual({});
    expect(cleanEvent("clic_lien", { vers: "/user/bob" })).toEqual({
      vers: "/user/[username]",
    });
  });
});
