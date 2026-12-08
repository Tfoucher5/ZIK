import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Desk } from "../desk.svelte.js";

const cand = (id, o = {}) => ({
  deezer_id: id,
  title: "Tchikita",
  artist: "JuL",
  score: 98,
  reasons: [],
  has_preview: true,
  ...o,
});
const track = (id, cands = [cand("1"), cand("2")]) => ({
  id,
  title: `Titre ${id}`,
  artist: "JuL",
  issues: [],
  candidates: cands,
});

let posts;
let replies;
function fakeFetch(url, opts) {
  if (opts?.method === "POST") {
    const body = JSON.parse(opts.body);
    posts.push(body);
    const r = replies.shift() ?? {
      ok: true,
      body: { undo: { trackId: body.trackId, before: {}, issueIds: [] } },
    };
    return Promise.resolve({ ok: r.ok, json: async () => r.body });
  }
  const id = new URL(url, "http://x").searchParams.get("id");
  return Promise.resolve({
    ok: true,
    json: async () => ({ url: id === "dead" ? null : `https://cdn/${id}.mp3` }),
  });
}

const audios = [];
const makeAudio = (url) => {
  const a = {
    url,
    currentTime: 9,
    play: vi.fn(() => Promise.resolve()),
    pause: vi.fn(),
  };
  audios.push(a);
  return a;
};

beforeEach(() => {
  posts = [];
  replies = [];
  audios.length = 0;
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
});
afterEach(() => vi.unstubAllGlobals());

const desk = (tracks = [track("a"), track("b"), track("c")]) =>
  new Desk(tracks, { makeAudio });

describe("poste du son", () => {
  it("premier titre, premier candidat choisi", () => {
    const d = desk();
    expect(d.current.id).toBe("a");
    expect(d.candidate.deezer_id).toBe("1");
    expect(d.total).toBe(3);
  });

  it("écoute toujours depuis 0, un seul son à la fois", async () => {
    const d = desk();
    await d.select(1);
    expect(d.selected).toBe(1);
    expect(audios[0]).toMatchObject({
      url: "https://cdn/2.mp3",
      currentTime: 0,
    });
    expect(d.playing).toBe(true);
    await d.play();
    expect(audios[0].pause).toHaveBeenCalled();
    d.toggle();
    expect(d.playing).toBe(false);
  });

  it("lien gardé quelques minutes : une seule demande", async () => {
    const d = desk();
    await d.play();
    await d.play();
    expect(fetch.mock.calls.filter(([u]) => u.includes("id=1"))).toHaveLength(
      1,
    );
  });

  it("extrait mort : message, pas de lecture", async () => {
    const d = desk([track("a", [cand("dead")])]);
    await d.play();
    expect(d.audioErr).toBe("Deezer ne donne plus l'extrait de ce candidat.");
    expect(audios).toHaveLength(0);
  });

  it("numéro hors liste ignoré, flèches en boucle", () => {
    const d = desk();
    d.select(5);
    expect(d.selected).toBe(0);
    d.move(-1);
    expect(d.selected).toBe(1);
    d.move(1);
    expect(d.selected).toBe(0);
  });

  it("valider : envoie le candidat, passe au suivant, garde de quoi annuler", async () => {
    const d = desk();
    d.move(1);
    await d.choose();
    expect(posts[0]).toEqual({ action: "choose", deezerId: "2", trackId: "a" });
    expect(d.current.id).toBe("b");
    expect(d.selected).toBe(0);
    expect(d.done).toBe(1);
    expect(d.session[0]).toMatchObject({ text: "Extrait Deezer, départ 0:00" });
  });

  it("vidéo signalée retirée : dit en mots", async () => {
    replies.push({ ok: true, body: { dropVideo: true, undo: {} } });
    const d = desk();
    await d.choose();
    expect(d.session[0].text).toBe("Extrait Deezer, vidéo signalée retirée");
  });

  it("échec d'enregistrement : le titre reste, message clair", async () => {
    replies.push({ ok: false, body: { error: "Enregistrement impossible." } });
    const d = desk();
    await d.choose();
    expect(d.current.id).toBe("a");
    expect(d.done).toBe(0);
    expect(d.error).toBe(
      "« Titre a » n'est pas enregistré : Enregistrement impossible.",
    );
  });

  it("passer : en fin de file, rien envoyé", () => {
    const d = desk();
    d.skip();
    expect(d.queue.map((t) => t.id)).toEqual(["b", "c", "a"]);
    expect(posts).toEqual([]);
  });

  it("ignorer puis annuler : le titre revient en tête", async () => {
    const d = desk();
    await d.ignore();
    expect(posts[0]).toEqual({ action: "skip", trackId: "a" });
    expect(d.session[0].text).toBe("Ignoré");
    await d.undo();
    expect(posts[1]).toMatchObject({ action: "undo", trackId: "a" });
    expect(d.current.id).toBe("a");
    expect(d.done).toBe(0);
    expect(d.session).toEqual([]);
  });

  it("annulation refusée : rien ne bouge", async () => {
    const d = desk();
    await d.ignore();
    replies.push({ ok: false, body: { error: "Annulation impossible." } });
    await d.undo();
    expect(d.current.id).toBe("b");
    expect(d.session).toHaveLength(1);
    expect(d.error).toMatch(/^Annulation impossible/);
  });

  it("pas de double envoi pendant un enregistrement", async () => {
    const d = desk();
    const a = d.choose();
    await d.choose();
    await a;
    expect(posts).toHaveLength(1);
  });

  it("file vide : rien ne casse", async () => {
    const d = desk([]);
    expect(d.current).toBeNull();
    await d.choose();
    await d.ignore();
    await d.undo();
    d.skip();
    await d.play();
    expect(posts).toEqual([]);
  });

  it("deux écoutes avant l'arrivée du lien : un seul son", async () => {
    const d = desk();
    const a = d.select(0);
    const b = d.select(0);
    await Promise.all([a, b]);
    expect(audios).toHaveLength(1);
  });

  it("extrait mort gardé 30 s : une seule demande", async () => {
    const d = desk([track("a", [cand("dead")])]);
    await d.play();
    await d.play();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it("changer de candidat efface le message d'extrait mort", async () => {
    const d = desk([track("a", [cand("dead"), cand("2")])]);
    await d.play();
    d.move(1);
    expect(d.audioErr).toBe("");
  });

  it("réseau coupé : message en français", async () => {
    fetch.mockImplementation(() =>
      Promise.reject(new TypeError("Failed to fetch")),
    );
    const d = desk();
    await d.choose();
    expect(d.error).toBe(
      "« Titre a » n'est pas enregistré : Connexion perdue.",
    );
  });

  it("passer pendant un enregistrement : sans effet, aucun titre perdu", async () => {
    const d = desk();
    const saving = d.choose();
    d.skip();
    await saving;
    expect(d.queue.map((t) => t.id)).toEqual(["b", "c"]);
  });

  it("écoute en panne réseau : dit, rien gardé", async () => {
    const d = desk();
    fetch.mockImplementationOnce(() =>
      Promise.resolve({ ok: false, json: async () => ({}) }),
    );
    await d.play();
    expect(d.audioErr).toBe("Connexion perdue.");
    await d.play();
    expect(audios).toHaveLength(1);
  });

  it("l'échec tardif de l'ancien son ne coupe pas l'état du nouveau", async () => {
    const d = desk();
    let reject;
    const first = makeAudio;
    d.makeAudio = (url) => {
      const a = first(url);
      if (audios.length === 1)
        a.play = () => new Promise((_, ko) => (reject = ko));
      return a;
    };
    d.select(0);
    await vi.waitFor(() => expect(audios).toHaveLength(1));
    await d.select(1);
    reject(new Error("pause"));
    await Promise.resolve();
    expect(d.playing).toBe(true);
  });

  it("précharge le premier extrait des deux prochains titres", async () => {
    const d = desk();
    d.prefetch();
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
  });
});
