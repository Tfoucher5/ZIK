import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { COMMANDS, EVENTS, PROTOCOL, ROLES } from "../salon.js";

// Lecture du code tel qu'il est écrit : un message hors du contrat, sans
// handler, jamais envoyé ou jamais écouté casse la CI au lieu de la soirée.

// Signature des noms du contrat pour chaque numéro de protocole
// 2 : mêmes noms, les commandes des écrans portent un cmdId
const SIGNATURES = { 1: "9778ffbeb341", 2: "9778ffbeb341" };

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const CONTRACT = new Set([...COMMANDS, ...EVENTS]);
// Textes « salon_… » qui ne sont pas des messages Socket.io
const NOT_MESSAGES = {
  // salon_code : clé de stockage du téléphone ; salon_players : table du profil
  client: [
    "salon_at",
    "salon_auto_resume",
    "salon_call",
    "salon_notice_off",
    "salon_notice_on",
    "salon_code",
    "salon_players",
    "salon_support_message",
    "salon_user",
  ],
  // salon_players : table ; salon_ferme : type d'événement du journal
  server: ["salon_ferme", "salon_players"],
};

function sources(path, keep = () => true) {
  const p = join(ROOT, path);
  if (!statSync(p).isDirectory()) return [readFileSync(p, "utf8")];
  return readdirSync(p).flatMap((name) => {
    const sub = join(path, name);
    if (statSync(join(ROOT, sub)).isDirectory())
      return name === "__tests__" ? [] : sources(sub, keep);
    return /\.(js|svelte)$/.test(name) && keep(name)
      ? [readFileSync(join(ROOT, sub), "utf8")]
      : [];
  });
}
const all = (texts, re) =>
  new Set(texts.flatMap((t) => [...t.matchAll(re)].map((m) => m[1])));

const socketCode = sources("src/lib/server/socket");
const server = [...sources("src/lib/server"), ...sources("server.js")];
// Écrans : tout ce qui tourne dans le navigateur, sans les fichiers serveur
const browser = (name) => !/(^\+server|\.server)\.js$/.test(name);
const client = [
  ...sources("src/lib/components", browser),
  ...sources("src/lib/client", browser),
  ...sources("src/routes", browser),
];

const handled = all(server, /safe\(\s*socket,\s*"(salon_\w+)"/g);
// emit("x", …), emitSplit(io, code, "x", …)
const emitted = all(
  server,
  /\b(?:emit|emitSplit)\(\s*(?:[\w.`${}:]+,\s*)*"(salon_\w+)"/g,
);
const listened = all(client, /\.on\(\s*["'](salon_\w+)["']/g);
// Envoyé = cité ailleurs que dans une écoute
const sent = all(client, /(?<!\.on\(\s*)["'`](salon_\w+)["'`]/g);
const clientNames = all(client, /["'`](salon_\w+)["'`]/g);
const serverNames = all(socketCode, /["'`](salon_\w+)["'`]/g);

describe("contrat de ZIK Soirée", () => {
  it("chaque commande a un rôle connu", () => {
    const inconnus = Object.entries(ROLES).filter(
      ([, r]) => !["public", "player", "admin"].includes(r),
    );
    expect(inconnus).toEqual([]);
    // Une commande « public » échappe à roles.test.js : la liste est figée
    const publiques = COMMANDS.filter((c) => ROLES[c] === "public");
    expect(publiques.sort()).toEqual([
      "salon_join_control",
      "salon_join_host",
      "salon_join_player",
      "salon_queue_leave",
      "salon_reclaim_request",
    ]);
  });

  it("pas de doublon dans le contrat", () => {
    expect(new Set(COMMANDS).size).toBe(COMMANDS.length);
    expect(new Set(EVENTS).size).toBe(EVENTS.length);
  });

  it("un contrat qui change monte le numéro de protocole", () => {
    const names = [[...COMMANDS].sort(), [...EVENTS].sort()];
    const sig = createHash("sha256")
      .update(JSON.stringify(names))
      .digest("hex")
      .slice(0, 12);
    // Nouvelle signature : monter PROTOCOL et l'ajouter à SIGNATURES (voir le
    // commentaire de PROTOCOL : son de la TV à vérifier avant le passage à 2)
    expect(SIGNATURES[PROTOCOL], `PROTOCOL ${PROTOCOL}`).toBe(sig);
  });

  it("chaque commande a son handler safe(), chaque handler est au contrat", () => {
    expect([...handled].sort()).toEqual([...COMMANDS].sort());
  });

  it("aucun handler de soirée hors de safe()", () => {
    const raw = all(
      server.filter((t) => !t.includes("export function safe(")),
      /\.on\(\s*["'`](salon_\w+)/g,
    );
    expect([...raw]).toEqual([]);
  });

  it("chaque commande est vraiment envoyée par un écran", () => {
    expect(COMMANDS.filter((c) => !sent.has(c))).toEqual([]);
  });

  it("chaque message émis par le serveur est au contrat, et inversement", () => {
    expect([...emitted].filter((e) => !EVENTS.includes(e))).toEqual([]);
    expect(EVENTS.filter((e) => !emitted.has(e))).toEqual([]);
  });

  it("chaque message du serveur est écouté par un écran, et rien d'autre", () => {
    expect(EVENTS.filter((e) => !listened.has(e))).toEqual([]);
    expect([...listened].filter((e) => !EVENTS.includes(e))).toEqual([]);
  });

  it("aucun nom salon_… inconnu, ni côté écrans ni côté serveur", () => {
    const unknown = (names, side) =>
      [...names].filter(
        (n) => !CONTRACT.has(n) && !NOT_MESSAGES[side].includes(n),
      );
    expect(unknown(clientNames, "client")).toEqual([]);
    expect(unknown(serverNames, "server")).toEqual([]);
  });
});
