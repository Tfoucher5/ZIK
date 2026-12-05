import { describe, it, expect, vi } from "vitest";
import { reloadIfStale } from "../perime.js";
import { PROTOCOL } from "../../../../shared/protocol/salon.js";

const NOUVEAU = PROTOCOL + 1;
const CODE = "ABCD";

function store() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
  };
}

// Réponse du serveur : la page elle-même, 503 en maintenance (hooks.server.js)
function setup({
  status = 200,
  onLine = true,
  storage = store(),
  key = "k",
} = {}) {
  let fire = () => {};
  const socket = {
    connected: true,
    onAny: vi.fn((fn) => (fire = fn)),
    offAny: vi.fn(),
    serveur: (name) => fire(name),
  };
  let answer;
  const deps = {
    timers: globalThis,
    fetch: vi.fn(() => new Promise((r) => (answer = () => r({ status })))),
    reload: vi.fn(),
    key: vi.fn(() => key),
    loc: { pathname: "/salon/host", search: `?code=${CODE.toLowerCase()}` },
    storage,
    doc: { fullscreenElement: null },
    nav: { onLine },
  };
  const repond = async () => {
    await Promise.resolve();
    answer?.();
  };
  return { socket, deps, repond };
}

async function run(data, s, code = CODE) {
  const p = reloadIfStale(data, s.socket, { code, deps: s.deps });
  await s.repond();
  return p;
}

const perime = { protocol: NOUVEAU, calm: true };

describe("TV ou régie restée sur une ancienne version", () => {
  it("même version ou ancien serveur sans numéro : rien", async () => {
    for (const data of [
      { protocol: PROTOCOL, calm: true },
      { calm: true },
      null,
    ]) {
      const s = setup();
      expect(await run(data, s)).toBe(false);
      expect(s.deps.fetch).not.toHaveBeenCalled();
    }
  });

  it("soirée hors accueil : jamais de rechargement", async () => {
    const s = setup();
    expect(await run({ protocol: NOUVEAU, calm: false }, s)).toBe(false);
    expect(s.deps.reload).not.toHaveBeenCalled();
  });

  it("accueil et page qui répond : recharge une seule fois par version", async () => {
    const s = setup();
    expect(await run(perime, s)).toBe(true);
    expect(s.deps.fetch.mock.calls[0][0]).toBe("/salon/host?code=abcd");
    expect(s.socket.offAny).toHaveBeenCalled();
    // Rechargée mais toujours ancienne (cache) : pas de boucle
    expect(await run(perime, s)).toBe(false);
    // Bascule entre deux versions : chacune ne recharge qu'une fois
    expect(await run({ protocol: NOUVEAU + 1, calm: true }, s)).toBe(true);
    expect(await run(perime, s)).toBe(false);
    expect(s.deps.reload).toHaveBeenCalledTimes(2);
  });

  it("sans stockage de session : jamais (il bouclerait)", async () => {
    const refuse = () => {
      throw new Error("SecurityError");
    };
    const bloque = setup({ storage: { getItem: refuse, setItem: refuse } });
    const muet = setup({ storage: { getItem: () => null, setItem() {} } });
    expect(await run(perime, bloque)).toBe(false);
    expect(await run(perime, muet)).toBe(false);
    expect(bloque.deps.reload).not.toHaveBeenCalled();
    expect(muet.deps.reload).not.toHaveBeenCalled();
  });

  it("maintenance (page en 503) ou hors ligne : on reste", async () => {
    const maintenance = setup({ status: 503 });
    const off = setup({ onLine: false });
    expect(await run(perime, maintenance)).toBe(false);
    expect(await run(perime, off)).toBe(false);
    expect(maintenance.deps.reload).not.toHaveBeenCalled();
    expect(off.deps.reload).not.toHaveBeenCalled();
  });

  it("TV en plein écran : on la laisse (le rechargement le perdrait)", async () => {
    const s = setup();
    s.deps.doc.fullscreenElement = {};
    expect(await run(perime, s)).toBe(false);
    expect(s.deps.fetch).not.toHaveBeenCalled();
  });

  it("podium de soirée lancé pendant la vérification : on reste", async () => {
    const s = setup();
    const p = reloadIfStale(perime, s.socket, { code: CODE, deps: s.deps });
    s.socket.serveur("salon_evening");
    await s.repond();
    expect(await p).toBe(false);
  });

  it("clé de régie seulement en mémoire : on garde l'écran", async () => {
    const s = setup({ key: null });
    expect(await run(perime, s)).toBe(false);
    expect(s.deps.key).toHaveBeenCalledWith(CODE);
    expect(s.deps.reload).not.toHaveBeenCalled();
  });

  it("adresse sur un autre code que le salon rejoint : on garde l'écran", async () => {
    const s = setup();
    expect(await run(perime, s, "WXYZ")).toBe(false);
    expect(await run(perime, s, "")).toBe(false);
    expect(s.deps.reload).not.toHaveBeenCalled();
  });

  it("la partie se lance pendant la vérification : pas de rechargement", async () => {
    const s = setup();
    const p = reloadIfStale(perime, s.socket, { code: CODE, deps: s.deps });
    s.socket.serveur("salon_roster");
    s.socket.serveur("salon_game_starting");
    await s.repond();
    expect(await p).toBe(false);
    expect(s.deps.reload).not.toHaveBeenCalled();
  });

  it("préparation des médias seule : le rechargement a bien lieu", async () => {
    const s = setup();
    const p = reloadIfStale(perime, s.socket, { code: CODE, deps: s.deps });
    s.socket.serveur("salon_media_check");
    await s.repond();
    expect(await p).toBe(true);
  });

  it("connexion coupée pendant la vérification : pas de rechargement", async () => {
    const s = setup();
    const p = reloadIfStale(perime, s.socket, { code: CODE, deps: s.deps });
    s.socket.connected = false;
    await s.repond();
    expect(await p).toBe(false);
    expect(s.deps.reload).not.toHaveBeenCalled();
  });
});
