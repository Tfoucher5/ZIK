import { describe, it, expect } from "vitest";
import { render } from "svelte/server";
import AudioReveal from "../reveal/AudioReveal.svelte";
import RevealBand from "../reveal/RevealBand.svelte";

const texte = (html) =>
  html
    .replace(/<!--[^]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ");

const roundEnd = (o = {}) => ({
  answer: "Stromae - Alors on danse",
  cover: "https://exemple.test/pochette.jpg",
  reason: "Temps écoulé !",
  firstFinder: "Inès",
  correctChoiceIndex: 1,
  reveal: {
    mode: "free",
    special: null,
    players: 12,
    found: 7,
    fastest: { username: "Inès", s: 2.4 },
    streak: { username: "Sam", n: 4 },
    parts: { both: 4, title: 2, artist: 1 },
  },
  ...o,
});

const tv = (re) => render(AudioReveal, { props: { roundEnd: re } }).body;
const bande = (re, clip = false) =>
  render(RevealBand, { props: { roundEnd: re, clip } }).body;

describe("révélation TV : rendu sans exception", () => {
  it("réponse libre : disque, pochette, combien ont trouvé", () => {
    const html = tv(roundEnd());
    expect(html).toContain("pochette.jpg");
    expect(texte(html)).toMatch(/Ont trouvé 7 \/ 12/);
  });

  it("révélation d'avant la mise à jour (sans reveal) : disque seul", () => {
    const html = tv(roundEnd({ reveal: undefined }));
    expect(html).toContain('class="rd');
    expect(html).not.toContain('class="rf');
    expect(texte(bande(roundEnd({ reveal: undefined })))).toMatch(
      /Le plus rapide Inès/,
    );
  });

  it("révélation du lot précédent (votes en nombres, sans mode)", () => {
    const old = { ...roundEnd().reveal, mode: undefined };
    expect(() =>
      tv(roundEnd({ reveal: { ...old, votes: [1, 2] } })),
    ).not.toThrow();
  });

  it("sans pochette : pochette générée au disque et au bandeau", () => {
    const re = roundEnd({ cover: null });
    expect(texte(tv(re))).toMatch(/ST STROMAE|ST Stromae/);
    expect(bande(re)).toContain("ca-gen");
  });

  it("QCM : les votes, la bonne case marquée", () => {
    const html = tv(
      roundEnd({
        reveal: {
          ...roundEnd().reveal,
          mode: "multiple",
          votes: [
            { label: "Stromae — Formidable", n: 2 },
            { label: "Stromae — Alors on danse", n: 7 },
          ],
        },
      }),
    );
    expect(html.match(/reveal-correct/g)).toHaveLength(1);
    expect(texte(html)).toMatch(/Alors on danse 7/);
  });

  it("bandeau : sur-titre, le plus rapide et la série", () => {
    const t = texte(
      bande(roundEnd({ reveal: { ...roundEnd().reveal, special: "double" } })),
    );
    expect(t).toMatch(/Points doubles · Temps écoulé !/);
    expect(t).toMatch(/Le plus rapide Inès · 2,4 s/);
    expect(t).toMatch(/Série Sam · 4 de suite/);
  });
});
