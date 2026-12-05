import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// Navigateur simulé : stockages, adresse, écouteurs, envoi
function navigateur({ search = "", pathname = "/", referrer = "" } = {}) {
  const local = {};
  const session = {};
  const store = (o) => ({
    getItem: (k) => o[k] ?? null,
    setItem: (k, v) => (o[k] = String(v)),
    removeItem: (k) => delete o[k],
  });
  const ecouteurs = {};
  const envois = [];
  vi.stubGlobal("localStorage", store(local));
  vi.stubGlobal("sessionStorage", store(session));
  vi.stubGlobal("location", {
    search,
    pathname,
    href: `https://www.zik-music.fr${pathname}${search}`,
    origin: "https://www.zik-music.fr",
  });
  vi.stubGlobal("document", { referrer, visibilityState: "visible" });
  vi.stubGlobal("addEventListener", (type, fn) => (ecouteurs[type] = fn));
  vi.stubGlobal("navigator", {
    sendBeacon: vi.fn((url, blob) => {
      envois.push({ url, blob, beacon: true });
      return true;
    }),
  });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, init) => envois.push({ url, ...init })),
  );
  return { local, session, ecouteurs, envois };
}

async function charger() {
  vi.resetModules();
  const m = await import("../mesure.js");
  const e = await import("../mesureEnvoi.js");
  return { ...m, ...e };
}

const corps = async (envoi) =>
  JSON.parse(envoi.body ?? (await envoi.blob.text()));

beforeEach(() => vi.useFakeTimers({ now: Date.parse("2026-12-04T20:00:00Z") }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("file du navigateur", () => {
  it("page vue : id de route sans groupes, temps passé sur la précédente", async () => {
    navigateur();
    const { pageVue, file } = await charger();
    pageVue("/(site)/(v2)/salon");
    pageVue("/(site)/(v2)/salon");
    vi.advanceTimersByTime(4000);
    pageVue("/(site)/user/[username]");
    pageVue(null);
    expect(file.map((e) => [e.n, e.p, e.x])).toEqual([
      ["page_vue", "/salon", undefined],
      ["page_quittee", "/salon", { ms: 4000 }],
      ["page_vue", "/user/[username]", undefined],
      ["page_quittee", "/user/[username]", { ms: 0 }],
      ["page_vue", "/[inconnue]", undefined],
    ]);
  });

  it("QR : temps entre le scan et l'arrivée dans la partie, une seule fois", async () => {
    navigateur();
    const { qrScanne, qrRejoint, file } = await charger();
    qrRejoint();
    qrScanne();
    vi.advanceTimersByTime(7000);
    qrRejoint();
    qrRejoint();
    expect(file.map((e) => [e.n, e.x])).toEqual([
      ["qr_scanne", undefined],
      ["qr_rejoint", { ms: 7000 }],
    ]);
  });

  it("opposition : plus rien n'est noté, l'identifiant est oublié", async () => {
    const { local } = navigateur();
    const { couperMesure, mesure, mesureCoupee, file, demarrer } =
      await charger();
    demarrer();
    expect(local.zik_mesure_id).toBeDefined();
    mesure("page_vue");
    couperMesure(true);
    expect(file).toEqual([]);
    expect(local.zik_mesure_id).toBeUndefined();
    expect(mesureCoupee()).toBe(true);
    mesure("page_vue");
    expect(file).toEqual([]);
    couperMesure(false);
    mesure("page_vue");
    expect(file).toHaveLength(1);
  });

  it("opposition puis reprise : nouvelle visite, nouvel identifiant, envoi relancé une seule fois", async () => {
    const { local, session, envois } = navigateur();
    const { opposer, demarrer, mesure, file } = await charger();
    demarrer();
    const avant = { id: local.zik_mesure_id, s: session.zik_mesure_s };
    mesure("page_vue");
    opposer(true);
    expect(session.zik_mesure_s).toBeUndefined();
    expect(local.zik_mesure_id).toBeUndefined();
    vi.advanceTimersByTime(10_000);
    expect(envois).toEqual([]);

    opposer(false);
    expect(local.zik_mesure_id).not.toBe(avant.id);
    expect(session.zik_mesure_s).not.toBe(avant.s);
    mesure("page_vue");
    vi.advanceTimersByTime(10_000);
    expect(envois).toHaveLength(1);
    const body = await corps(envois[0]);
    expect(body.v).toBe(JSON.parse(local.zik_mesure_id).id);
    expect(file).toEqual([]);
  });

  it("opposition déjà enregistrée : rien ne démarre", async () => {
    const { local } = navigateur();
    local.zik_mesure_off = "1";
    const { mesure, demarrer, file } = await charger();
    demarrer();
    mesure("page_vue");
    expect(file).toEqual([]);
    expect(local.zik_mesure_id).toBeUndefined();
  });
});

describe("envoi groupé", () => {
  it("toutes les 10 s, délai relatif, lots de 50 au plus", async () => {
    const { envois } = navigateur();
    const { demarrer, mesure, pageVue } = await charger();
    demarrer();
    pageVue("/(site)/pro");
    vi.advanceTimersByTime(3000);
    for (let i = 0; i < 60; i++) mesure("clic_cta", { nom: "x" });
    vi.advanceTimersByTime(7000);
    expect(envois).toHaveLength(2);
    const [a, b] = [await corps(envois[0]), await corps(envois[1])];
    expect(a.e).toHaveLength(50);
    expect(b.e).toHaveLength(11);
    expect(a.e[0]).toEqual({ n: "page_vue", p: "/pro", d: 10_000 });
    expect(a.e[1]).toMatchObject({ n: "clic_cta", d: 7000 });
    expect(a).toMatchObject({ s: b.s, v: b.v, r: "", u: "" });
    expect(envois[0]).toMatchObject({ method: "POST", keepalive: true });
    vi.advanceTimersByTime(10_000);
    expect(envois).toHaveLength(2);
  });

  it("à la fermeture : page quittée, sendBeacon en application/json", async () => {
    const { envois, ecouteurs } = navigateur();
    const { demarrer, pageVue } = await charger();
    demarrer();
    pageVue("/(site)/salon");
    vi.advanceTimersByTime(2000);
    ecouteurs.pagehide();
    expect(envois).toHaveLength(1);
    expect(envois[0].url).toBe("/api/e");
    expect(envois[0].blob.type).toBe("application/json");
    expect((await corps(envois[0])).e.map((e) => e.n)).toEqual([
      "page_vue",
      "page_quittee",
    ]);
  });

  it("onglet caché : envoi par sendBeacon, fetch si le navigateur refuse", async () => {
    const { envois, ecouteurs } = navigateur();
    const { demarrer, mesure } = await charger();
    demarrer();
    navigator.sendBeacon.mockReturnValue(false);
    mesure("page_vue");
    document.visibilityState = "hidden";
    ecouteurs.visibilitychange();
    expect(envois).toEqual([expect.objectContaining({ keepalive: true })]);
  });

  it("identifiant de visiteur : 13 mois, jamais prolongé", async () => {
    const { local } = navigateur();
    let m = await charger();
    m.demarrer();
    const premier = JSON.parse(local.zik_mesure_id);
    expect(premier.exp - Date.now()).toBe(395 * 24 * 3600 * 1000);

    vi.setSystemTime(Date.now() + 200 * 24 * 3600 * 1000);
    m = await charger();
    m.demarrer();
    expect(JSON.parse(local.zik_mesure_id)).toEqual(premier);

    vi.setSystemTime(Date.now() + 200 * 24 * 3600 * 1000);
    m = await charger();
    m.demarrer();
    expect(JSON.parse(local.zik_mesure_id).id).not.toBe(premier.id);
  });

  it("arrivée par le QR d'une soirée ou un autre site : provenance de la session", async () => {
    const { session } = navigateur({
      pathname: "/salon/play",
      search: "?code=ABC123",
    });
    const m = await charger();
    m.demarrer();
    expect(JSON.parse(session.zik_mesure_s)).toMatchObject({ r: "", u: "qr" });

    const autre = navigateur({
      search: "?utm_source=tiktok",
      referrer: "https://www.google.fr/search?q=blind+test",
    });
    (await charger()).demarrer();
    expect(JSON.parse(autre.session.zik_mesure_s)).toMatchObject({
      r: "https://www.google.fr",
      u: "tiktok",
    });
  });

  it("stockage bloqué : pas d'identifiant, pas de mesure, pas d'erreur", async () => {
    navigateur();
    vi.stubGlobal("localStorage", {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceeded");
      },
      removeItem: () => {},
    });
    const { demarrer, mesure, file } = await charger();
    mesure("page_vue");
    expect(() => demarrer()).not.toThrow();
    expect(file).toEqual([]);
  });
});

describe("clics", () => {
  const lien = (href, zone) => ({
    dataset: {},
    getAttribute: () => href,
    closest: (sel) =>
      sel === "[data-zone]"
        ? zone && { dataset: { zone } }
        : sel === "nav, header, footer"
          ? { localName: "nav" }
          : null,
  });
  const clic = (el) => ({ target: { closest: () => el } });

  it("liens internes avec leur zone, boutons marqués par leur nom seul", async () => {
    const { ecouteurs } = navigateur();
    const { demarrer, file } = await charger();
    demarrer();
    ecouteurs.click(clic(lien("/user/Theo?x=1", "hero")));
    ecouteurs.click(clic(lien("/pro")));
    ecouteurs.click(clic(lien("https://www.youtube.com/")));
    ecouteurs.click(clic(lien("http://[")));
    ecouteurs.click(clic({ dataset: { mesure: "oauth_google" } }));
    ecouteurs.click(clic(null));
    ecouteurs.click({ target: null });
    expect(file.map((e) => [e.n, e.x])).toEqual([
      ["clic_lien", { vers: "/user/[username]", zone: "hero" }],
      ["clic_lien", { vers: "/pro", zone: "nav" }],
      ["clic_cta", { nom: "oauth_google" }],
    ]);
  });
});
