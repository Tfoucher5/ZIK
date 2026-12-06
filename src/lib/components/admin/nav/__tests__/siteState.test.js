import { describe, it, expect } from "vitest";
import { render } from "svelte/server";
import SiteState from "../SiteState.svelte";

const live = (over = {}) => ({
  calls: 0,
  players: 0,
  salons: 0,
  rooms: 0,
  ...over,
});
const view = (props) => {
  const html = render(SiteState, { props }).body;
  return {
    html,
    text: html
      .replace(/<!--[^]*?-->/g, "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
    href: html.match(/href="([^"]+)"/)?.[1],
  };
};

describe("SiteState, verdict du site", () => {
  it("chargement", () => {
    expect(view({ alerts: null }).text).toContain("Chargement…");
  });

  it("une soirée appelle : rouge, et mène là où on répond", () => {
    const v = view({
      alerts: { todo: 3, live: live({ calls: 1, players: 40, salons: 2 }) },
    });
    expect(v.text).toContain("Une soirée appelle");
    expect(v.text).toContain("2 soirées · 40 joueurs");
    expect(v.html).toContain("bad");
    expect(v.href).toBe("/admin/salons");
  });

  it("des choses à voir, personne ne joue", () => {
    const v = view({ alerts: { todo: 2, live: live() } });
    expect(v.text).toContain("2 choses à voir");
    expect(v.text).toContain("Personne ne joue");
    expect(v.href).toBe("/admin");
  });

  it("tout roule", () => {
    const v = view({
      alerts: { todo: 0, live: live({ players: 1, salons: 1 }) },
    });
    expect(v.text).toContain("Tout roule");
    expect(v.text).toContain("1 soirée · 1 joueur");
    expect(v.html).toContain("good");
  });

  it("alertes injoignables : ne dit jamais « Tout roule »", () => {
    const v = view({ alerts: { todo: 0, live: live() }, failed: true });
    expect(v.text).toContain("État injoignable");
    expect(v.text).not.toContain("Tout roule");
  });

  it("compact : le verdict seul", () => {
    const v = view({
      alerts: { todo: 0, live: live({ players: 5, salons: 1 }) },
      compact: true,
    });
    expect(v.text).toBe("Tout roule");
  });
});
