import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  saveSalonKey,
  lastSalon,
  forgetSalon,
  openLastSalon,
  saveSetup,
  readSetup,
  setupFor,
  goToStripe,
  attachSalonTo,
} from "../salonClient.js";
import { FREE_MAX_TEAMS } from "../../data/proPlans.js";
import { listenHost } from "../../components/salon/host/hostEvents.js";

let store;
beforeEach(() => {
  store = {};
  vi.stubGlobal("localStorage", {
    getItem: (k) => store[k] ?? null,
    setItem: (k, v) => (store[k] = String(v)),
    removeItem: (k) => delete store[k],
  });
});
afterEach(() => vi.unstubAllGlobals());

describe("hôte qui revient dans sa soirée", () => {
  it("la dernière soirée créée est proposée pendant 12 h", () => {
    saveSalonKey("ABC123", "cle");
    const at = JSON.parse(store.zik_salon_last).at;
    expect(lastSalon(at + 60_000)).toBe("ABC123");
    expect(lastSalon(at + 12 * 60 * 60 * 1000)).toBeNull();
  });

  it("sans la clé de régie, rien n'est proposé", () => {
    saveSalonKey("ABC123", "cle");
    delete store.zik_salon_key_ABC123;
    expect(lastSalon()).toBeNull();
  });

  it("oublier une soirée ne touche pas à une plus récente", () => {
    saveSalonKey("ABC123", "cle");
    saveSalonKey("XYZ789", "cle2");
    forgetSalon("ABC123");
    expect(lastSalon()).toBe("XYZ789");
    forgetSalon("XYZ789");
    expect(lastSalon()).toBeNull();
  });

  it("salon fermé pour de bon : la TV qui ne le retrouve pas le fait oublier", () => {
    saveSalonKey("ABC123", "cle");
    const ecoute = {};
    const h = { code: "ABC123", joined: false };
    listenHost(h, { on: (ev, fn) => (ecoute[ev] = fn) });
    ecoute.salon_error({ message: "Salon introuvable." });
    expect(lastSalon()).toBeNull();
  });
});

describe("carte « votre soirée est encore ouverte »", () => {
  const repond = (status) => async () => ({ ok: status === 200, status });

  it("s'affiche seulement si le serveur dit la soirée ouverte", async () => {
    saveSalonKey("ABC123", "cle");
    expect(await openLastSalon(repond(200))).toBe("ABC123");
  });

  it("soirée fermée : rien ne s'affiche et elle est oubliée", async () => {
    saveSalonKey("ABC123", "cle");
    expect(await openLastSalon(repond(404))).toBeNull();
    expect(lastSalon()).toBeNull();
  });

  it("réseau en panne : rien ne s'affiche, mais rien n'est oublié", async () => {
    saveSalonKey("ABC123", "cle");
    const panne = async () => {
      throw new Error("offline");
    };
    expect(await openLastSalon(panne)).toBeNull();
    expect(lastSalon()).toBe("ABC123");
  });
});

describe("dernière préparation de soirée", () => {
  const defaults = { maxRounds: 10, specials: false, teamCount: 0 };

  it("reprend playlists et réglages encore valables", () => {
    saveSetup(["a", "gone"], { maxRounds: 15, specials: true, teamCount: 2 });
    expect(readSetup(defaults)).toEqual({
      playlistIds: ["a", "gone"],
      settings: { maxRounds: 15, specials: true, teamCount: 2 },
    });
  });

  it("ignore une sauvegarde absente, corrompue ou de mauvais type", () => {
    expect(readSetup(defaults)).toBeNull();
    store.zik_salon_setup = "{pas du json";
    expect(readSetup(defaults)).toBeNull();
    store.zik_salon_setup = JSON.stringify({
      playlistIds: "a",
      settings: { maxRounds: "999", inconnu: 1 },
    });
    expect(readSetup(defaults)).toEqual({
      playlistIds: [],
      settings: {},
    });
  });
});

describe("réglages repris selon l'offre de l'hôte", () => {
  const defaults = {
    maxRounds: 10,
    roundDuration: 30,
    answerMode: "multiple",
    manualNext: false,
    showAnswerDuration: 7,
    teamCount: 0,
    specials: false,
  };
  const saved = {
    answerMode: "buzzer",
    specials: true,
    teamCount: 6,
    maxRounds: 15,
  };

  it("sans Pro : ni buzzer, ni manches spéciales, équipes plafonnées", () => {
    expect(setupFor(saved, false, defaults)).toMatchObject({
      answerMode: "multiple",
      specials: false,
      teamCount: FREE_MAX_TEAMS,
      maxRounds: 15,
    });
  });

  it("avec Pro : tout est repris", () => {
    expect(setupFor(saved, true, defaults)).toMatchObject(saved);
  });

  it("partage des playlists : repris s'il vaut oui ou non, sinon coupé", () => {
    const d = { ...defaults, sharePlaylists: false };
    expect(setupFor({ sharePlaylists: true }, false, d).sharePlaylists).toBe(
      true,
    );
    for (const v of ["oui", 1, null])
      expect(setupFor({ sharePlaylists: v }, false, d).sharePlaylists).toBe(
        false,
      );
  });

  it("une valeur hors des choix proposés retombe sur le défaut", () => {
    const s = setupFor(
      { maxRounds: 999, roundDuration: 7, answerMode: "foo" },
      true,
      defaults,
    );
    expect(s).toMatchObject({
      maxRounds: 10,
      roundDuration: 30,
      answerMode: "multiple",
    });
  });

  it("nom de la soirée : repris s'il fait 30 signes au plus, sinon champ vide", () => {
    const d = { ...defaults, title: "" };
    expect(setupFor({ title: "Quiz du jeudi" }, false, d).title).toBe(
      "Quiz du jeudi",
    );
    for (const title of [42, { a: 1 }, null, "x".repeat(31)])
      expect(setupFor({ title }, true, d).title).toBe("");
    expect(setupFor({}, false, d).title).toBe("");
  });
});

describe("Stripe qui ne répond pas", () => {
  const sb = {
    auth: { getSession: async () => ({ data: { session: null } }) },
  };
  beforeEach(() =>
    vi.stubGlobal("fetch", async () => ({ ok: false, json: async () => ({}) })),
  );

  it("tutoie par défaut, /pro passe son message au vouvoiement", async () => {
    await expect(goToStripe(sb, "/api/pro/portal")).rejects.toThrow(
      "Stripe ne répond pas, réessaie dans un instant.",
    );
    await expect(
      goToStripe(sb, "/api/pro/portal", {}, "Réessayez."),
    ).rejects.toThrow("Réessayez.");
  });

  it("rattachement : rend la réponse sans partir chez Stripe", async () => {
    for (const activated of [true, false]) {
      vi.stubGlobal("fetch", async () => ({
        ok: true,
        json: async () => ({ activated }),
      }));
      expect(await goToStripe(sb, "/api/pro/checkout")).toEqual({
        activated,
      });
    }
  });

  it("réseau coupé : le message de la page, pas celui du navigateur", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(
      goToStripe(sb, "/api/pro/checkout", {}, "Réessayez."),
    ).rejects.toThrow("Réessayez.");
    await expect(
      attachSalonTo(sb, "KZ4P2M", "cle", "Réessayez."),
    ).rejects.toThrow("Réessayez.");
  });

  it("rattachement : jamais de navigation, une page de paiement est une erreur", async () => {
    const href = "http://x/pro";
    vi.stubGlobal("window", { location: { href } });
    const body = vi.fn();
    vi.stubGlobal("fetch", async (path, init) => {
      body(JSON.parse(init.body));
      return { ok: true, json: async () => ({ url: "https://pay" }) };
    });
    await expect(attachSalonTo(sb, "KZ4P2M", "cle", "Panne.")).rejects.toThrow(
      "Panne.",
    );
    expect(window.location.href).toBe(href);
    expect(body).toHaveBeenCalledWith({
      salon: "KZ4P2M",
      key: "cle",
      attach: true,
    });
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      json: async () => ({ activated: false }),
    }));
    expect(await attachSalonTo(sb, "KZ4P2M", "cle", "Panne.")).toEqual({
      activated: false,
    });
  });

  it("rattachement : refus (403, 404) distinct d'une panne (401, 429, 500, réseau)", async () => {
    const reponse = (status) =>
      vi.stubGlobal("fetch", async () => ({
        ok: false,
        status,
        json: async () => ({ error: "Cette soirée n'est plus en cours." }),
      }));
    for (const status of [403, 404]) {
      reponse(status);
      await expect(
        attachSalonTo(sb, "KZ4P2M", "cle", "Panne."),
      ).rejects.toMatchObject({
        message: "Cette soirée n'est plus en cours.",
        refused: true,
      });
    }
    for (const status of [400, 401, 429, 500, 502]) {
      reponse(status);
      const e = await attachSalonTo(sb, "KZ4P2M", "cle", "Panne.").catch(
        (x) => x,
      );
      expect(e.message, String(status)).toBe("Panne.");
      expect(e.refused).toBeUndefined();
    }
  });

  it("réponse sans page de paiement ni activation : erreur", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: true, json: async () => ({}) }));
    await expect(goToStripe(sb, "/api/pro/checkout")).rejects.toThrow(
      "Stripe ne répond pas",
    );
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      json: async () => ({ activated: "oui" }),
    }));
    await expect(goToStripe(sb, "/api/pro/checkout")).rejects.toThrow();
  });
});
