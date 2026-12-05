import { describe, it, expect } from "vitest";
import { render } from "svelte/server";
import { endedLine, inviteHref, podium } from "../endView.js";
import { listenPlayer } from "../playerEvents.js";
import InviteCard from "../InviteCard.svelte";
import PlayEnded from "../PlayEnded.svelte";

const texte = (html) =>
  html
    .replace(/<!--[^]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;| /g, " ")
    .replace(/\s+/g, " ");

describe("boucle joueur → organisateur : textes", () => {
  it("lien de l'invitation : le code du salon d'origine, rien d'autre", () => {
    expect(inviteHref("K7P2QX")).toBe("/salon?ref=invite&depuis=K7P2QX");
    expect(inviteHref("A&B")).toBe("/salon?ref=invite&depuis=A%26B");
  });

  it("fin de soirée : place au cumul, sinon dernière partie, sinon rien", () => {
    expect(
      endedLine({
        night: { games: 3, ranking: { me: { rank: 2 }, count: 12 } },
      }),
    ).toBe("3 parties ce soir · tu es à la 2e place");
    expect(endedLine({ finalRanking: { me: { rank: 5 }, count: 12 } })).toBe(
      "Dernière partie : 5e sur 12",
    );
    expect(endedLine({})).toBeNull();
  });

  it("podium : les trois premiers, plus soi-même au-delà", () => {
    const top = [1, 2, 3].map((rank) => ({ username: `J${rank}`, rank }));
    expect(podium({ top, me: { username: "Moi", rank: 5 } })).toHaveLength(4);
    expect(podium({ top, me: top[1] })).toHaveLength(3);
    expect(podium(null)).toEqual([]);
  });
});

describe("boucle : le téléphone sait s'il peut inviter", () => {
  it("salon gratuit : invitation ; salon Pro : rien", () => {
    globalThis.localStorage ??= { setItem: () => {} };
    for (const invite of [true, false]) {
      const handlers = {};
      const p = { joined: false, ended: true };
      listenPlayer(p, { on: (e, fn) => (handlers[e] = fn) }, "K7P2QX", "Lou");
      handlers.salon_joined({
        username: "Lou",
        token: "t",
        roster: {},
        settings: { invite },
      });
      expect(p.invite).toBe(invite);
      expect(p.ended).toBe(false);
    }
  });
});

describe("boucle : rendu des écrans", () => {
  it("fin de partie : carte calme, lien suivi", () => {
    const html = render(InviteCard, { props: { code: "K7P2QX" } }).body;
    expect(texte(html)).toMatch(/Ça t'a plu \? Lance la tienne/);
    expect(html).toContain('href="/salon?ref=invite&amp;depuis=K7P2QX"');
    expect(html).toContain('data-mesure="organiser_fin_partie"');
    expect(html).not.toContain("plus tard");
  });

  it("soirée terminée : merci, place, invitation devant, autre soirée", () => {
    const p = {
      username: "Lou",
      code: "K7P2QX",
      invite: true,
      finalRanking: { me: { rank: 5 }, count: 12 },
    };
    const t = texte(render(PlayEnded, { props: { p } }).body);
    expect(t).toMatch(/Soirée terminée Merci d'avoir joué/);
    expect(t).toMatch(/Dernière partie : 5e sur 12/);
    expect(t).toMatch(/À toi d'organiser la prochaine/);
    expect(t).toMatch(/M'envoyer le lien pour plus tard/);
    expect(t).toMatch(/Rejoindre une autre soirée/);
  });

  it("soirée Pro terminée : merci, jamais l'invitation", () => {
    const p = { username: "Lou", code: "K7P2QX", invite: false };
    const t = texte(render(PlayEnded, { props: { p } }).body);
    expect(t).toMatch(/Merci d'avoir joué/);
    expect(t).not.toMatch(/organiser/i);
  });

  it("aucun nom d'hôte ni de lieu dans l'invitation", () => {
    const p = {
      username: "Lou",
      code: "K7P2QX",
      invite: true,
      title: "Bar du Port",
    };
    expect(render(PlayEnded, { props: { p } }).body).not.toContain(
      "Bar du Port",
    );
  });
});
