import { describe, it, expect, beforeEach } from "vitest";
import { analytics } from "../../../state.js";
import { MAX_CLIENT, resetAnalytics } from "../buffer.js";
import { track } from "../track.js";
import {
  MAX_BODY,
  MAX_EVENTS,
  deviceOf,
  parseBatch,
  receive,
} from "../collect.js";

const V = "6f1c2b4e-8d3a-4c5b-9e7f-1a2b3c4d5e6f";
const S = "7a2d3c5f-9e4b-4d6c-8f80-2b3c4d5e6f70";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
const PC =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36";
const NOW = Date.parse("2026-12-04T20:00:00Z");
const lot = (e, extra = {}) => ({ v: V, s: S, r: "", u: "", e, ...extra });
const parse = (body, ua = PC) => parseBatch(body, { userAgent: ua, now: NOW });

let ip = 0;
// Une adresse neuve par test : le plafond par IP ne déborde pas d'un test à l'autre
const recoit = (body, opts = {}) =>
  receive(typeof body === "string" ? body : JSON.stringify(body), {
    ip: `10.0.0.${++ip}`,
    userAgent: PC,
    now: NOW,
    ...opts,
  });

beforeEach(() => resetAnalytics());

describe("lot reçu du navigateur", () => {
  it("une ligne par événement, heure du serveur moins le délai", () => {
    const rows = parse(
      lot(
        [
          { n: "page_vue", p: "/salon", d: 0 },
          { n: "clic_lien", p: "/", d: 5000, x: { vers: "/pro", zone: "nav" } },
        ],
        { r: "https://www.google.fr", u: "" },
      ),
      IPHONE,
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      name: "page_vue",
      visitor: V,
      session: S,
      page: "/salon",
      source: "google",
      device: "mobile",
      at: "2026-12-04T20:00:00.000Z",
      props: {},
    });
    expect(rows[1]).toMatchObject({
      at: "2026-12-04T19:59:55.000Z",
      props: { vers: "/pro", zone: "nav" },
    });
  });

  it("utm_source et QR d'une soirée priment, arrivée directe sinon", () => {
    const src = (r, u) =>
      parse(lot([{ n: "page_vue", p: "/", d: 0 }], { r, u }))[0].source;
    expect(src("", "qr")).toBe("qr");
    expect(src("https://www.tiktok.com", "Newsletter")).toBe("newsletter");
    expect(src("", "")).toBe("direct");
    expect(src("https://www.zik-music.fr", "")).toBe("direct");
    expect(src(42, { a: 1 })).toBe("direct");
    // Rien qui ferait échouer l'écriture du lot en base
    expect(src("", "tik\u0000tok")).toBe("tiktok");
    expect(src("", "x\ud800y")).toBe("xy");
    expect(src("", "\u0000")).toBeNull();
    expect(src("", "Été 2026 <b>")).toBe("t2026b");
  });

  it("chemins sans code de salon ni pseudo, même si le navigateur en envoie", () => {
    const rows = parse(
      lot([
        { n: "page_vue", p: "/user/theo_du_93", d: 0 },
        { n: "page_vue", p: "/salon/play?code=ABC123", d: 0 },
        {
          n: "clic_lien",
          p: "/(site)/room/[code]",
          d: 0,
          x: { vers: "/results/9f8e7d", zone: "page" },
        },
      ]),
    );
    expect(rows.map((r) => r.page)).toEqual([
      "/user/[username]",
      "/salon/play",
      "/room/[code]",
    ]);
    expect(rows[2].props.vers).toBe("/results/[id]");
  });

  it("entrées hostiles : lot refusé ou événement écarté, jamais d'exception", () => {
    const ok = { n: "page_vue", p: "/", d: 0 };
    for (const body of [
      null,
      "texte",
      42,
      [],
      {},
      lot(ok),
      { ...lot([ok]), v: "pas-un-uuid" },
      { ...lot([ok]), s: "'; drop table ops.events; --" },
      { ...lot([ok]), v: V.toUpperCase() },
      { ...lot([ok]), e: "page_vue" },
      { ...lot([ok]), e: { 0: ok } },
      { ...lot([ok]), v: [V] },
      { ...lot([ok]), s: [S] },
      { ...lot([ok]), v: { toString: () => V } },
    ])
      expect(parse(body)).toEqual([]);

    const rows = parse(
      lot([
        { n: "inconnu", p: "/", d: 0 },
        { n: "paiement_ok", p: "/", d: 0, x: { offre: "night" } },
        { n: "__proto__", p: "/", d: 0 },
        { n: "constructor", p: "/", d: 0 },
        { n: "page_vue", p: "/", d: -1 },
        { n: "page_vue", p: "/", d: 1.5 },
        { n: "page_vue", p: "/", d: "0" },
        { n: "page_vue", p: "/", d: 25 * 3600 * 1000 },
        null,
        "page_vue",
        { n: "page_vue", p: { toString: 1 }, d: 0 },
      ]),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].page).toBeNull();
  });

  it("nom d'événement qui n'est pas une chaîne : écarté", () => {
    expect(parse(lot([{ n: ["page_vue"], p: "/", d: 0 }]))).toEqual([]);
  });

  it("propriétés : seules celles prévues, au bon type, jamais de texte libre", () => {
    const [row] = parse(
      lot([
        {
          n: "clic_cta",
          p: "/",
          d: 0,
          x: { nom: "Lancer la soirée de Théo", email: "a@b.fr" },
        },
      ]),
    );
    expect(row.props).toEqual({});
    const [ms] = parse(
      lot([{ n: "page_quittee", p: "/", d: 0, x: { ms: 1e12, autre: 1 } }]),
    );
    expect(ms.props).toEqual({});
  });

  it("au plus 50 événements par lot", () => {
    const e = Array.from({ length: 80 }, () => ({
      n: "page_vue",
      p: "/",
      d: 0,
    }));
    expect(parse(lot(e))).toHaveLength(MAX_EVENTS);
  });

  it("robots et navigateurs sans identité : rien", () => {
    const body = lot([{ n: "page_vue", p: "/", d: 0 }]);
    expect(parse(body, "Googlebot/2.1")).toEqual([]);
    expect(parse(body, "HeadlessChrome")).toEqual([]);
    expect(parse(body, null)).toEqual([]);
  });

  it("appareil : téléphone, tablette ou ordinateur", () => {
    expect(deviceOf(IPHONE)).toBe("mobile");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile")).toBe(
      "mobile",
    );
    expect(deviceOf("Mozilla/5.0 (iPad; CPU OS 17_0)")).toBe("tablette");
    expect(deviceOf("Mozilla/5.0 (Linux; Android 14; SM-X710)")).toBe(
      "tablette",
    );
    expect(deviceOf(PC)).toBe("pc");
  });
});

describe("réception sur /api/e", () => {
  const unEvenement = lot([{ n: "page_vue", p: "/", d: 0 }]);

  it("met le lot en tampon", () => {
    expect(recoit(unEvenement)).toBe(1);
    expect(analytics.queue).toHaveLength(1);
    // Rien de la requête n'est gardé
    expect(JSON.stringify(analytics.queue[0])).not.toMatch(/10\.0\.0|Windows/);
  });

  it("corps trop gros, illisible ou absent : ignoré sans lever", () => {
    expect(recoit("x".repeat(MAX_BODY + 1))).toBe(0);
    expect(recoit("{pas du json")).toBe(0);
    expect(recoit(null)).toBe(0);
    expect(recoit(undefined)).toBe(0);
    expect(analytics.queue).toEqual([]);
  });

  const cinquante = (v) =>
    lot(
      Array.from({ length: 50 }, () => ({ n: "page_vue", p: "/", d: 0 })),
      {
        v,
      },
    );

  it("budget par visiteur : 120 événements par minute", () => {
    const visiteur = "1b2c3d4e-5f60-4718-8a9b-0c1d2e3f4a5b";
    let reçus = 0;
    for (let i = 0; i < 5; i++) reçus += recoit(cinquante(visiteur));
    expect(reçus).toBe(120);
  });

  it("budget par adresse, en événements : un script qui change d'identifiant plafonne à 600 lignes par minute", () => {
    let reçus = 0;
    for (let i = 0; i < 40; i++) {
      const v = `${String(i).padStart(8, "0")}-8d3a-4c5b-9e7f-1a2b3c4d5e6f`;
      reçus += recoit(cinquante(v), { ip: "192.0.2.1" });
    }
    expect(reçus).toBe(600);
    // Une autre adresse n'est pas touchée
    expect(recoit(unEvenement)).toBe(1);
  });

  it("tampon presque plein : le navigateur est refusé, la part des soirées reste libre", () => {
    analytics.queue.length = MAX_CLIENT;
    expect(recoit(unEvenement)).toBe(0);
    expect(analytics.dropped).toBe(1);
    expect(track("partie_finie", { joueurs: 2, manches: 3 })).toBe(true);
  });
});
