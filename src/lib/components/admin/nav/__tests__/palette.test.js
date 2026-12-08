import { describe, it, expect, vi, afterEach } from "vitest";
import { paletteGroups, remember, readRecent } from "../palette.js";
import { Palette } from "../palette.svelte.js";

const remote = {
  salon: { code: "K7P2QX", phase: "round" },
  tracks: [{ id: 1, title: "Tchikita", artist: "JuL" }],
  playlists: [{ id: "p 1", name: "Rap", track_count: 12, is_official: true }],
  players: [{ id: "u1", username: "jul.tchk" }],
};

describe("Chercher : groupes", () => {
  it("dans l'ordre : soirée, titres, playlists, joueurs, pages", () => {
    const g = paletteGroups("cœur", remote);
    expect(g.map((x) => x.title)).toEqual([
      "Soirée",
      "Titres",
      "Playlists",
      "Joueurs",
      "Pages",
    ]);
    expect(g[0].items[0].href).toBe("/admin/coeur?code=K7P2QX");
    expect(g[1].items[0]).toMatchObject({
      label: "Tchikita · JuL",
      sub: "Titre du catalogue",
      href: "/admin/tracks?q=Tchikita&open=1",
    });
    expect(g[2].items[0]).toMatchObject({
      sub: "12 titres · officielle",
      href: "/admin/playlists/p%201",
    });
    expect(g[4].items[0].href).toBe("/admin/coeur");
  });

  it("titres homonymes : une adresse chacun", () => {
    const g = paletteGroups("hello", {
      tracks: [
        { id: 7, title: "Hello", artist: "Adele" },
        { id: 8, title: "Hello", artist: "Martin Solveig" },
      ],
    });
    const hrefs = g[0].items.map((i) => i.href);
    expect(new Set(hrefs).size).toBe(2);
  });

  it("sans réponse du serveur : seulement les pages, groupes vides retirés", () => {
    expect(paletteGroups("reglages", null).map((x) => x.title)).toEqual([
      "Pages",
    ]);
    expect(paletteGroups("zzzzqqq", {})).toEqual([]);
  });
});

describe("Chercher : dernières fiches", () => {
  it("5 au plus, la plus récente en tête, sans doublon", () => {
    let list = [];
    for (let i = 0; i < 7; i++)
      list = remember(list, { label: `${i}`, href: `/admin/x${i}` });
    list = remember(list, { label: "3", href: "/admin/x3" });
    expect(list.map((i) => i.href)).toEqual([
      "/admin/x3",
      "/admin/x6",
      "/admin/x5",
      "/admin/x4",
      "/admin/x2",
    ]);
  });

  it("stockage abîmé ou hostile : ignoré", () => {
    const s = (v) => ({ getItem: () => v });
    expect(readRecent(s("{pas du json"))).toEqual([]);
    expect(readRecent(s('{"a":1}'))).toEqual([]);
    expect(
      readRecent(
        s(
          JSON.stringify([{ href: "javascript:alert(1)" }, { href: "/admin" }]),
        ),
      ),
    ).toEqual([{ href: "/admin" }]);
    expect(readRecent(null)).toEqual([]);
  });
});

describe("Chercher : état", () => {
  afterEach(() => vi.useRealTimers());
  const store = () => {
    const m = new Map();
    return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  };

  it("une requête par pause de frappe, seule la dernière réponse compte", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn(async (url) => ({
      ok: true,
      json: async () => ({ tracks: [{ title: url, artist: "a", id: 1 }] }),
    }));
    const p = new Palette(fetcher, store());
    p.type("j");
    p.type("ju");
    p.type("jul");
    await vi.advanceTimersByTimeAsync(200);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith("/api/admin/search?q=jul");
    expect(p.remote.tracks[0].title).toBe("/api/admin/search?q=jul");
    p.type("");
    expect(p.remote).toBeNull();
  });

  it("serveur en panne : message, puis rétabli au coup suivant", async () => {
    vi.useFakeTimers();
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValueOnce({ ok: true, json: async () => ({}) });
    const p = new Palette(fetcher, store());
    p.type("jul");
    await vi.advanceTimersByTimeAsync(200);
    expect(p.failed).toBe(true);
    expect(p.remote).toBeNull();
    expect(p.loading).toBe(false);
    p.retry();
    expect(p.loading).toBe(true);
    await vi.advanceTimersByTimeAsync(200);
    expect(p.failed).toBe(false);
    expect(p.loading).toBe(false);
  });

  it("flèches qui bouclent, choix mémorisé dans les dernières fiches", () => {
    const s = store();
    const p = new Palette(vi.fn(), s);
    p.recent = [
      { label: "A", href: "/admin/a" },
      { label: "B", href: "/admin/b" },
    ];
    p.move(-1);
    expect(p.active).toBe(1);
    expect(p.pick()).toBe("/admin/b");
    expect(new Palette(vi.fn(), s).recent[0].href).toBe("/admin/b");
    p.reset();
    expect(p.query).toBe("");
  });
});
