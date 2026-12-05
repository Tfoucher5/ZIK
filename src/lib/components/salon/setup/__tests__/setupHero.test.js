import { describe, it, expect } from "vitest";
import { render } from "svelte/server";
import SetupHero from "../SetupHero.svelte";

const texte = (html) =>
  html
    .replace(/<!--[^]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;|\u00a0/g, " ")
    .replace(/\s+/g, " ");

describe("haut de la création", () => {
  it("visite normale : « Ce soir, c'est blind test »", () => {
    expect(texte(render(SetupHero).body)).toMatch(/Ce soir, c'est blind test/);
  });

  it("après une partie : arrivée neutre, playlists partagées dites", () => {
    const t = texte(
      render(SetupHero, { props: { fromParty: true, shared: true } }).body,
    );
    expect(t).toMatch(/Après ta partie/);
    expect(t).toMatch(/À toi d'organiser la prochaine/);
    expect(t).toMatch(/l'hôte les a partagées/);
    const sans = texte(render(SetupHero, { props: { fromParty: true } }).body);
    expect(sans).not.toMatch(/partagées/);
  });
});
