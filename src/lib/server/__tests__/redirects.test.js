import { describe, it, expect } from "vitest";
import { permanentRedirect } from "../redirects.js";
import { findTheme } from "../../data/blindTestThemes.js";

describe("permanentRedirect", () => {
  it("envoie /blind-test/soiree vers /soiree", () => {
    expect(permanentRedirect("/blind-test/soiree")).toBe("/soiree");
    expect(permanentRedirect("/blind-test/soiree/")).toBe("/soiree");
  });

  it("envoie /portfolio vers l'accueil", () => {
    expect(permanentRedirect("/portfolio")).toBe("/");
  });

  it("laisse passer les autres pages", () => {
    for (const p of ["/", "/soiree", "/blind-test/rap-fr", "/portfolio/x"])
      expect(permanentRedirect(p), p).toBeNull();
  });

  it("le thème soirée est retiré du sitemap et des listes de thèmes", () => {
    expect(findTheme("soiree")).toBeFalsy();
  });
});
