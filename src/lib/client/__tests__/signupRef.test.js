import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { rememberSignupRef, signupRef } from "../signupRef.js";

const sources = () =>
  readdirSync("src", { recursive: true })
    .map((f) => join("src", f).replaceAll("\\", "/"))
    .filter((f) => /\.(svelte|js)$/.test(f) && !f.includes("__tests__"));

// Chaque ouverture du formulaire d'inscription, et chaque lien ?auth=register
const CALL_RE = /openAuthModal\??\.?\(\s*["']register["'][^)]*\)/g;
const LINK_RE = /["'`][^"'`\s]*[?&]auth=register[^"'`\s]*/g;
const REF_RE = /\bref:\s*["']([\w-]+)["']|[?&]ref=([\w-]+)/g;

describe("rememberSignupRef", () => {
  beforeEach(() => {
    const store = new Map();
    vi.stubGlobal("localStorage", {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, v),
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("garde la provenance une journée", () => {
    vi.useFakeTimers();
    rememberSignupRef("topband");
    expect(signupRef()).toBe("topband");
    vi.advanceTimersByTime(25 * 3600 * 1000);
    expect(signupRef()).toBeNull();
  });

  it("la dernière provenance l'emporte", () => {
    rememberSignupRef("nav");
    rememberSignupRef("zikle-archives");
    expect(signupRef()).toBe("zikle-archives");
  });
});

describe("boutons d'inscription", () => {
  const files = sources().map((f) => [f, readFileSync(f, "utf8")]);

  it("chaque bouton d'inscription marque sa provenance", () => {
    const missing = [];
    for (const [f, code] of files) {
      for (const [call] of code.matchAll(CALL_RE))
        if (!call.includes("ref:")) missing.push(`${f}: ${call}`);
      for (const [link] of code.matchAll(LINK_RE))
        if (!/[?&]ref=[\w-]/.test(link)) missing.push(`${f}: ${link}`);
    }
    expect(missing).toEqual([]);
  });

  it("repère les liens d'inscription sans provenance, où qu'ils mènent", () => {
    const sans = (code) =>
      [...code.matchAll(LINK_RE)].filter(([l]) => !/[?&]ref=[\w-]/.test(l));
    expect(sans(`href="/jouer?auth=register"`)).toHaveLength(1);
    expect(sans(`goto('/?x=1&auth=register')`)).toHaveLength(1);
    expect(sans("`/rooms?auth=register&ref=rooms`")).toHaveLength(0);
    expect(sans(`// ?auth=register&ref=… : commentaire`)).toHaveLength(0);
  });

  it("openAuthModal du layout enregistre la provenance reçue", () => {
    const layout = readFileSync("src/routes/(site)/+layout.svelte", "utf8");
    const corps = layout.match(
      /function openAuthModal\(view = 'login', opts = \{\}\) \{([^}]*)\}/,
    );
    expect(corps?.[1]).toContain("if (opts.ref) rememberSignupRef(opts.ref);");
  });

  it("une provenance courte et distincte par emplacement", () => {
    const seen = new Map();
    for (const [f, code] of files)
      for (const m of code.matchAll(REF_RE)) {
        const ref = m[1] ?? m[2];
        expect(ref.length, ref).toBeLessThanOrEqual(20);
        expect(seen.get(ref) ?? f, `${ref} déjà utilisé`).toBe(f);
        seen.set(ref, f);
      }
    expect([...seen.keys()]).toEqual(
      expect.arrayContaining([
        "topband",
        "topband-menu",
        "nav",
        "zikle-archives",
        "room-guest",
        "cards",
      ]),
    );
  });
});
