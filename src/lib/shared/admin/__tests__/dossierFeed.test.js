import { describe, it, expect } from "vitest";
import { feedLine } from "../dossierFeed.js";
import { ALLOWED, PHASES } from "../../../server/socket/salon/phases.js";
import { ROLES } from "../../protocol/salon.js";

describe("ligne « refus » du dossier d'appel", () => {
  it("dit qui, quel geste et à quel moment, en français", () => {
    expect(
      feedLine({
        type: "refus",
        data: { handler: "salon_reveal", phase: "summary", role: "screen" },
      }),
    ).toMatchObject({
      who: "TV",
      what: "« révéler » refusé pendant la réponse",
      cat: "regie",
      tone: "warn",
    });
    expect(
      feedLine({ type: "refus", data: { handler: "salon_x", phase: "?" } }),
    ).toMatchObject({ who: "Régie", what: "« salon_x » refusé à ce moment" });
  });

  it("chaque geste de la régie de la table et chaque phase ont leur mot", () => {
    const gestes = Object.keys(ALLOWED).filter(
      (c) =>
        ROLES[c] === "admin" &&
        !["salon_music_ready", "salon_video_failed"].includes(c),
    );
    for (const handler of gestes)
      for (const phase of PHASES) {
        const { what } = feedLine({ type: "refus", data: { handler, phase } });
        expect(what).not.toMatch(/salon_|à ce moment/);
      }
  });
});
