import { describe, it, expect, vi } from "vitest";
import { permanentRedirect } from "../redirects.js";
import { findTheme } from "../../data/blindTestThemes.js";

vi.mock("../config.js", () => {
  const chain = {
    schema: () => chain,
    from: () => chain,
    select: () => chain,
    eq: () => chain,
    order: () => chain,
    limit: async () => ({ data: [{ code: "ROCK01", last_active_at: null }] }),
  };
  return { supabase: chain };
});
vi.mock("../services/music/artistPages.js", () => ({
  listArtists: async () => [{ slug: "werenoi", name: "Werenoi" }],
}));

const { GET } = await import("../../../routes/sitemap.xml/+server.js");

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

  it("le thème soirée n'existe plus", () => {
    expect(findTheme("soiree")).toBeFalsy();
  });
});

describe("sitemap", () => {
  const locs = async () =>
    [...(await (await GET()).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (m) => m[1].replace("https://www.zik-music.fr", ""),
    );

  it("ne liste ni les pages redirigées ni les archives en noindex", async () => {
    const urls = await locs();
    for (const p of [
      "/blind-test/soiree",
      "/portfolio",
      "/zikle/archives",
      "/defi/archives",
    ])
      expect(urls, p).not.toContain(p);
  });

  it("garde les pages indexées", async () => {
    expect(await locs()).toEqual(
      expect.arrayContaining([
        "/",
        "/soiree",
        "/blind-test/rap-fr",
        "/blind-test/artiste/werenoi",
        "/room/ROCK01",
      ]),
    );
  });
});
