import { describe, it, expect, beforeEach } from "vitest";
import { analytics } from "../../../state.js";
import { MAX_QUEUE, resetAnalytics } from "../buffer.js";
import { VERSION, track } from "../track.js";

beforeEach(() => resetAnalytics());

describe("track() côté serveur", () => {
  it("met l'événement en tampon, sans visiteur ni page, avec la version", () => {
    expect(track("partie_finie", { joueurs: 5, manches: 10 })).toBe(true);
    expect(analytics.queue[0]).toEqual({
      name: "partie_finie",
      at: expect.any(String),
      version: VERSION,
      props: { joueurs: 5, manches: 10 },
    });
    expect(VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it("garde le compte de l'hôte à part, pour écarter les comptes admin", () => {
    track("soiree_creee", { compte: true }, "hote-1");
    track("reconnexion", undefined, null);
    expect(analytics.queue[0]).toMatchObject({
      host: "hote-1",
      props: { compte: true },
    });
    expect(analytics.queue[1]).not.toHaveProperty("host");
  });

  it("propriétés hors liste ou hors type retirées", () => {
    track("soiree_creee", {
      pro: "oui",
      compte: true,
      mode: "buzzer",
      code: "ABC123",
    });
    expect(analytics.queue[0].props).toEqual({ compte: true, mode: "buzzer" });
  });

  it("ne lève jamais, quoi qu'on lui passe", () => {
    const piege = {
      get joueurs() {
        throw new Error("piège");
      },
    };
    for (const args of [
      [],
      [null],
      ["inconnu"],
      ["partie_finie", piege],
      ["premiere_musique", Number.NaN],
      [{ name: "x" }, "props"],
    ])
      expect(() => track(...args)).not.toThrow();
    expect(track("partie_finie", piege)).toBe(false);
    expect(track("inconnu")).toBe(false);
    expect(track("premiere_musique", { ms: Number.NaN })).toBe(true);
    expect(analytics.queue.at(-1).props).toEqual({});
  });

  it("tampon plein : jeté, sans bloquer", () => {
    analytics.queue.length = MAX_QUEUE;
    expect(track("reconnexion")).toBe(false);
    expect(analytics.dropped).toBe(1);
  });
});
