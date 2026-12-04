import { describe, it, expect, vi } from "vitest";

vi.mock("../config.js", () => ({
  supabase: {},
  getAdminClient: () => ({
    from: () => ({ insert: () => ({ then: () => {} }) }),
  }),
}));
vi.mock("$app/environment", () => ({ version: "test" }));

const { handle } = await import("../../../hooks.server.js");

function appel(chemin, routeId) {
  const event = {
    url: new URL(`https://zik.test${chemin}`),
    route: { id: routeId },
    isDataRequest: false,
    locals: {},
    request: new Request("https://zik.test/"),
    // Cookie de provenance déjà posé : pas d'écriture de visite ici
    cookies: {
      get: (nom) => (nom === "zik_src" ? "1" : undefined),
      set: () => {},
    },
  };
  const resolve = vi.fn(async () => new Response("page"));
  return handle({ event, resolve }).then((res) => ({ res, resolve }));
}

describe("pages retirées : redirection 301", () => {
  it("/portfolio part vers l'accueil en gardant la query", async () => {
    const { res, resolve } = await appel("/portfolio?utm_source=x", null);
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("/?utm_source=x");
    expect(resolve).not.toHaveBeenCalled();
  });

  it("/blind-test/soiree/ part vers /soiree", async () => {
    const { res, resolve } = await appel("/blind-test/soiree/", null);
    expect(res.status).toBe(301);
    expect(res.headers.get("location")).toBe("/soiree");
    expect(resolve).not.toHaveBeenCalled();
  });

  it.each([
    ["/api/rooms", "/(site)/api/rooms"],
    ["/salon/play", "/(site)/salon/play"],
    ["/blind-test/rap-fr", "/(site)/blind-test/[theme]"],
  ])("%s passe par la page", async (chemin, routeId) => {
    const { res, resolve } = await appel(chemin, routeId);
    expect(res.status).toBe(200);
    expect(resolve).toHaveBeenCalledOnce();
  });
});
