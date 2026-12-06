import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "fs";
import { FIELDS, newGame, undeclared } from "../shape.js";

const dir = new URL("..", import.meta.url);
const source = (f) => readFileSync(new URL(f, dir), "utf8");
const modules = readdirSync(dir).filter((f) => f.endsWith(".js"));

// Propriétés listées dans un @typedef de shape.js
function typedef(name) {
  const bloc = source("shape.js").split(`@typedef {object} ${name}\n`)[1];
  const fin = bloc.indexOf("*/");
  return [...bloc.slice(0, fin).matchAll(/@property \{.*?\} \[?(\w+)/g)].map(
    (m) => m[1],
  );
}

describe("forme de l'état du salon", () => {
  it("la liste des champs suit les typedefs", () => {
    expect(FIELDS.salon).toEqual(typedef("Salon"));
    expect(FIELDS.settings).toEqual(typedef("SalonSettings"));
    expect(FIELDS.game).toEqual(typedef("Game"));
    expect(FIELDS.player).toEqual(typedef("Player"));
  });

  it("une partie neuve n'a que des champs déclarés", () => {
    const salon = { game: newGame([]), settings: {}, players: {} };
    expect(undeclared(salon)).toEqual([]);
  });

  it("repère un champ né ailleurs", () => {
    const game = { ...newGame([]), surprise: 1 };
    const salon = {
      code: "X",
      intrus: true,
      game,
      settings: { title: "" },
      players: { alice: { username: "alice", oups: 0 } },
    };
    expect(undeclared(salon)).toEqual([
      "salon.intrus",
      "game.surprise",
      "players.alice.oups",
    ]);
  });

  // Toute écriture « salon.x = », « game.x ??= »… du moteur vise un champ déclaré
  it.each(modules)("%s n'écrit que des champs déclarés", (f) => {
    const ecrit =
      /\b(salon\.game|salon|game)\.(\w+)\s*(?:\?\?|\|\||&&)?=(?!=)/g;
    const hors = [];
    for (const [, objet, champ] of source(f).matchAll(ecrit)) {
      const kind = objet === "salon" ? "salon" : "game";
      if (!FIELDS[kind].includes(champ)) hors.push(`${objet}.${champ}`);
    }
    expect(hors).toEqual([]);
  });
});
