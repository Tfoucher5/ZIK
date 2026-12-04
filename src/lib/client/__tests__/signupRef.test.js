import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { rememberSignupRef, signupRef } from "../signupRef.js";

const SRC = new URL("../../../", import.meta.url).pathname;

function sources(dir = SRC) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : sources(p);
    return /\.(svelte|js)$/.test(e.name) ? [p] : [];
  });
}

// Chaque ouverture du formulaire d'inscription, et chaque lien ?auth=register
const CALL_RE = /openAuthModal\??\.?\(\s*["']register["'][^)]*\)/g;
const LINK_RE = /["'`]\/?\?auth=register(&ref=([\w-]+))?/g;
const REF_RE = /ref:\s*["']([\w-]+)["']|[?&]ref=([\w-]+)/g;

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
      for (const m of code.matchAll(LINK_RE))
        if (!m[2]) missing.push(`${f}: ${m[0]}`);
    }
    expect(missing).toEqual([]);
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
