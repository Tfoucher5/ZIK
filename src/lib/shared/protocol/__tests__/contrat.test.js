import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { COMMANDS, EVENTS, PROTOCOL } from "../salon.js";

// Lecture du code tel qu'il est écrit : un message hors du contrat, ou émis
// sans personne pour l'écouter, casse la CI au lieu de la soirée.

function sources(root, exts = [".js", ".svelte"]) {
  if (root.endsWith(".js")) return [readFileSync(root, "utf8")];
  const out = [];
  for (const name of readdirSync(root)) {
    const p = join(root, name);
    if (statSync(p).isDirectory()) {
      if (name !== "__tests__") out.push(...sources(p, exts));
    } else if (exts.some((e) => name.endsWith(e)))
      out.push(readFileSync(p, "utf8"));
  }
  return out;
}
const all = (texts, re) =>
  new Set(texts.flatMap((t) => [...t.matchAll(re)].map((m) => m[1])));

const server = [...sources("src/lib/server"), ...sources("server.js")];
const client = [
  ...sources("src/lib/components"),
  ...sources("src/lib/client"),
  ...sources("src/routes"),
];

const handled = all(server, /safe\(\s*socket,\s*"(salon_\w+)"/g);
// emit("x", …), emitSplit(io, code, "x", …) : le nom suit la parenthèse ou
// les premiers arguments
const emitted = all(
  server,
  /\b(?:emit|emitSplit)\(\s*(?:[\w.`${}:]+,\s*)*"(salon_\w+)"/g,
);
const listened = all(client, /\.on\(\s*["'](salon_\w+)["']/g);
const sent = all(client, /["'](salon_\w+)["']/g);

describe("contrat de ZIK Soirée", () => {
  it("numéro de protocole entier positif", () => {
    expect(Number.isInteger(PROTOCOL) && PROTOCOL > 0).toBe(true);
  });

  it("pas de doublon dans le contrat", () => {
    expect(new Set(COMMANDS).size).toBe(COMMANDS.length);
    expect(new Set(EVENTS).size).toBe(EVENTS.length);
  });

  it("chaque commande a son handler, chaque handler est au contrat", () => {
    expect([...handled].sort()).toEqual([...COMMANDS].sort());
  });

  it("chaque commande est envoyée par un écran", () => {
    expect(COMMANDS.filter((c) => !sent.has(c))).toEqual([]);
  });

  it("chaque message émis par le serveur est au contrat", () => {
    expect([...emitted].filter((e) => !EVENTS.includes(e))).toEqual([]);
    expect(EVENTS.filter((e) => !emitted.has(e))).toEqual([]);
  });

  it("chaque message du serveur est écouté par un écran, et rien d'autre", () => {
    expect(EVENTS.filter((e) => !listened.has(e))).toEqual([]);
    expect([...listened].filter((e) => !EVENTS.includes(e))).toEqual([]);
  });
});
