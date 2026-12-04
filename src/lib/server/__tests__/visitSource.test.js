import { describe, it, expect } from "vitest";
import { resolveSource, isTrackableVisit } from "../visitSource.js";

const params = (qs = "") => new URLSearchParams(qs);

describe("resolveSource", () => {
  it("classe une arrivée sans referrer en direct", () => {
    expect(resolveSource(null, params())).toMatchObject({
      source: "direct",
      medium: "direct",
    });
  });

  it("ignore un referrer interne", () => {
    expect(
      resolveSource("https://www.zik-music.fr/rooms", params()),
    ).toMatchObject({ source: "direct", medium: "direct" });
  });

  it("regroupe les domaines d'un même canal", () => {
    expect(
      resolveSource("https://old.reddit.com/r/france", params()),
    ).toMatchObject({
      source: "reddit",
      medium: "social",
    });
    expect(resolveSource("https://redd.it/abc", params())).toMatchObject({
      source: "reddit",
    });
  });

  it("distingue moteur de recherche et site référent", () => {
    expect(resolveSource("https://www.google.fr/", params())).toMatchObject({
      medium: "search",
    });
    expect(
      resolveSource("https://unblog.example.com/a", params()),
    ).toMatchObject({
      source: "unblog.example.com",
      medium: "referral",
    });
  });

  it("retire le www d'un référent inconnu", () => {
    expect(resolveSource("https://www.exemple.fr/x", params())).toMatchObject({
      source: "exemple.fr",
    });
  });

  it("fait primer les utm sur le referrer", () => {
    expect(
      resolveSource(
        "https://www.google.fr/",
        params("utm_source=affiche&utm_medium=qr&utm_campaign=bar-lyon"),
      ),
    ).toMatchObject({
      source: "affiche",
      medium: "qr",
      campaign: "bar-lyon",
    });
  });

  it("donne un medium par défaut à un utm_source seul", () => {
    expect(resolveSource(null, params("utm_source=flyer"))).toMatchObject({
      source: "flyer",
      medium: "campagne",
    });
  });

  it("conserve le host d'origine pour les référents", () => {
    expect(
      resolveSource("https://old.reddit.com/r/france", params()).referrerHost,
    ).toBe("old.reddit.com");
  });
});

describe("isTrackableVisit", () => {
  const visit = (over = {}) => ({
    method: "GET",
    pathname: "/",
    userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/126",
    accept: "text/html,application/xhtml+xml",
    ...over,
  });

  it("accepte une navigation normale", () => {
    expect(isTrackableVisit(visit())).toBe(true);
  });

  it("rejette les robots", () => {
    expect(isTrackableVisit(visit({ userAgent: "Googlebot/2.1" }))).toBe(false);
    expect(isTrackableVisit(visit({ userAgent: "WhatsApp/2.0 preview" }))).toBe(
      false,
    );
  });

  it("rejette l'api, l'admin et les fichiers", () => {
    expect(isTrackableVisit(visit({ pathname: "/api/rooms" }))).toBe(false);
    expect(isTrackableVisit(visit({ pathname: "/admin/dashboard" }))).toBe(
      false,
    );
    expect(isTrackableVisit(visit({ pathname: "/css/base.css" }))).toBe(false);
  });

  it("rejette les robots et outils qui ne disent pas « bot »", () => {
    for (const userAgent of [
      "facebookexternalhit/1.1",
      "meta-externalagent/1.1",
      "Mozilla/5.0 AppleWebKit/537.36 (compatible; ChatGPT-User/1.0)",
      "Mozilla/5.0 (compatible; Claude-User/1.0)",
      "python-requests/2.31.0",
      "Go-http-client/1.1",
      "Java/17.0.2",
      "okhttp/4.12.0",
      "axios/1.6.0",
      "Scrapy/2.11",
      "Mozilla/5.0 zgrab/0.x",
      "Mozilla/5.0 (compatible; CensysInspect/1.1)",
      "WhatsApp/2.23.20.0",
      "Mozilla/5.0 (compatible; GoogleOther)",
      "Pinterest/0.2 (+https://www.pinterest.com/bot.html)",
      "Mozilla/5.0 zgrab/0.x Nmap Scripting Engine",
      "Mozilla/5.0 (compatible; InternetMeasurement/1.0)",
    ])
      expect(isTrackableVisit(visit({ userAgent })), userAgent).toBe(false);
  });

  it("rejette les chemins de scan", () => {
    for (const pathname of [
      "/.git/config",
      "/.env",
      "/.aws/credentials",
      "/wp-admin",
      "/wp-login",
      "/blog/wp-includes/",
      "/wordpress",
      "/phpmyadmin/",
      "/cgi-bin/luci",
      "/vendor/phpunit/phpunit/src/Util/PHP/eval-stdin",
      "/actuator/health",
      "/config",
      "/backup",
    ])
      expect(isTrackableVisit(visit({ pathname })), pathname).toBe(false);
  });

  it("garde les vraies pages proches d'un chemin de scan", () => {
    for (const pathname of [
      "/blind-test/artiste/werenoi",
      "/user/config",
      "/room/OWA123",
      "/configurer",
      "/soiree",
    ])
      expect(isTrackableVisit(visit({ pathname })), pathname).toBe(true);
  });

  it("garde les navigateurs courants", () => {
    for (const userAgent of [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
      "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
      "Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0",
      // Navigateurs intégrés des applis : de vraies personnes
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [Pinterest/iOS]",
      "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36 [Pinterest/Android]",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 ChatGPT/1.2024.198",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Claude/0.9.3 Chrome/128.0 Electron/32.0 Safari/537.36",
      "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36 QRScanner/2.1",
    ])
      expect(isTrackableVisit(visit({ userAgent })), userAgent).toBe(true);
  });

  it("rejette ce qui n'est pas une page demandée en GET", () => {
    expect(isTrackableVisit(visit({ method: "POST" }))).toBe(false);
    expect(isTrackableVisit(visit({ accept: "application/json" }))).toBe(false);
    expect(isTrackableVisit(visit({ userAgent: null }))).toBe(false);
  });
});
