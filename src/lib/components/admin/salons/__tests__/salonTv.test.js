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
  it("manche en cours : chrono, titre entendu, classement avec partis signalés", () => {
    const html = render(SalonScreen, { props: { s: salon() } }).body;
    const t = text(html);
    expect(t).toContain("Manche 3");
    expect(html).toContain("--p: 0.5");
    expect(t).toContain("Stromae · Alors on danse");
    expect(t).toContain("1. Ana");
    expect(t).toContain("2. Bob Hors ligne");
    expect(t).toContain("3. Parti Parti");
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

describe("SalonScreen, cas du serveur", () => {
  const ring = (over) =>
    render(SalonScreen, { props: { s: salon(over) } }).body.includes(
      'class="ring',
    );

  it("pas d'anneau hors manche, même si le serveur garde un chrono", () => {
    expect(ring({ phase: "summary", timer: 12 })).toBe(false);
    expect(ring({ phase: "gameover", timer: 0 })).toBe(false);
    expect(ring({ phase: "lobby", timer: 4 })).toBe(false);
  });

  it("anneau calé sur la durée réelle (sprint)", () => {
    const html = render(SalonScreen, {
      props: { s: salon({ timer: 15, timerMax: 15 }) },
    }).body;
    expect(html).toContain("--p: 1");
  });

  it("au podium, le parti en tête reste premier", () => {
    const t = text(
      render(SalonScreen, {
        props: {
          s: salon({
            phase: "gameover",
            timer: 0,
            track: null,
            roster: [
              { username: "Zoé", score: 900, left: true },
              { username: "Ana", score: 300 },
            ],
          }),
        },
      }).body,
    );
    expect(t).toContain("1. Zoé Parti");
    expect(t).toContain("2. Ana");
  });

  it("lancement, réponse, panne, classement vide, frise masquée au-delà de 60", () => {
    const t = (over) =>
      text(render(SalonScreen, { props: { s: salon(over) } }).body);
    expect(t({ phase: "starting" })).toContain("Lancement");
    expect(t({ phase: "summary" })).toContain("Réponse");
    expect(t({ outage: true })).toContain("Musique en panne");
    expect(t({ roster: [] })).toContain("Personne encore");
    const html = render(SalonScreen, {
      props: { s: salon({ rounds: 61, maxRounds: 61 }) },
    }).body;
    expect(html).not.toContain('class="frise');
  });
});

describe("SalonLiveCard", () => {
  it("Pro offert, vidéo à corriger, carte ouverte, admin déjà là", () => {
    const html = render(SalonLiveCard, {
      props: {
        s: salon({
          pro: true,
          proGift: true,
          support: {
            open: true,
            requestedAt: Date.now(),
            adminJoined: true,
            messages: [],
          },
        }),
        selected: true,
        onOpen: () => {},
      },
    }).body;
    const t = text(html);
    expect(t).toContain("PRO OFFERT");
    expect(t).toContain("Corriger la vidéo");
    expect(t).toContain("Admin en ligne");
    expect(t).not.toContain("Plein");
    expect(html).toMatch(/class="salon a-card[^"]*open/);
  });

  it("sans titre en cours : pas de bouton vidéo", () => {
    const t = text(
      render(SalonLiveCard, {
        props: { s: salon({ track: null }), onOpen: () => {} },
      }).body,
    );
    expect(t).not.toContain("Corriger la vidéo");
  });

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
