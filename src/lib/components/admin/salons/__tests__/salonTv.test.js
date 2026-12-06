import { describe, it, expect } from "vitest";
import { render } from "svelte/server";
import SalonScreen from "../SalonScreen.svelte";
import SalonLiveCard from "../SalonLiveCard.svelte";

const salon = (over = {}) => ({
  code: "K7P2QX",
  pro: false,
  proGift: false,
  hostId: null,
  hostConnected: true,
  phase: "round",
  paused: false,
  outage: false,
  round: 3,
  maxRounds: 5,
  rounds: 5,
  timer: 15,
  players: 4,
  limitHits: 0,
  settings: { roundDuration: 30, teams: [] },
  roster: [
    { username: "Ana", score: 300 },
    { username: "Bob", score: 200, offline: true },
    { username: "Parti", score: 100, left: true },
  ],
  track: { id: 1, artist: "Stromae", title: "Alors on danse" },
  support: null,
  ...over,
});
const text = (html) =>
  html
    .replace(/<!--[^]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

describe("SalonScreen", () => {
  it("manche en cours : chrono, titre entendu, classement sans les partis", () => {
    const html = render(SalonScreen, { props: { s: salon() } }).body;
    const t = text(html);
    expect(t).toContain("Manche 3");
    expect(html).toContain("--p: 0.5");
    expect(t).toContain("Stromae · Alors on danse");
    expect(t).toContain("1. Ana");
    expect(t).toContain("2. Bob");
    expect(t).not.toContain("Parti");
    expect(html.match(/class="done[ "]/g)).toHaveLength(2);
    expect(html.match(/class="now[ "]/g)).toHaveLength(1);
  });

  it("accueil, pause et podium", () => {
    expect(
      text(
        render(SalonScreen, {
          props: { s: salon({ phase: "lobby", timer: null, track: null }) },
        }).body,
      ),
    ).toContain("Accueil");
    expect(
      text(render(SalonScreen, { props: { s: salon({ paused: true }) } }).body),
    ).toContain("En pause");
    const end = render(SalonScreen, {
      props: { s: salon({ phase: "gameover", timer: null, track: null }) },
    }).body;
    expect(text(end)).toContain("Podium");
    expect(end.match(/class="done[ "]/g)).toHaveLength(5);
  });
});

describe("SalonLiveCard", () => {
  it("salon qui appelle : bandeau rouge, phrase de l'hôte, action en magenta", () => {
    const html = render(SalonLiveCard, {
      props: {
        s: salon({
          support: {
            open: true,
            requestedAt: Date.now() - 120_000,
            messages: [{ from: "host", text: "la musique coupe" }],
          },
        }),
        onOpen: () => {},
      },
    }).body;
    const t = text(html);
    expect(t).toContain("Appelle depuis");
    expect(t).toContain("« la musique coupe »");
    expect(t).toContain("Répondre et dépanner");
    expect(html).toMatch(/a-btn small[^"]*primary/);
  });

  it("salon calme : pas d'alerte, plein si gratuit à la limite", () => {
    const t = text(
      render(SalonLiveCard, {
        props: { s: salon({ players: 12 }), onOpen: () => {} },
      }).body,
    );
    expect(t).not.toContain("Appelle");
    expect(t).toContain("12 joueurs");
    expect(t).toContain("Plein (12)");
    expect(t).toContain("Dépanner");
  });
});
