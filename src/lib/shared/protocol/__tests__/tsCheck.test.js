import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Le moteur de la soirée et le code partagé sont vérifiés par svelte-check
// (jsconfig.json) : un fichier nouveau sans « // @ts-check » y échapperait.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../../../..");
const DOSSIERS = ["src/lib/server/socket", "src/lib/shared"];
// Jeu en ligne : maintenu sans nouveau chantier ; context.js lit le navigateur
// (Element, navigator.connection) et attend ses types
const HORS = [
  "src/lib/server/socket/game/",
  "src/lib/shared/reports/context.js",
];

function fichiers(dir) {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const sub = `${dir}/${name}`;
    if (statSync(join(ROOT, sub)).isDirectory())
      return name === "__tests__" ? [] : fichiers(sub);
    return name.endsWith(".js") ? [sub] : [];
  });
}

const suivis = () =>
  DOSSIERS.flatMap(fichiers).filter((f) => !HORS.some((h) => f.startsWith(h)));
const texte = (f) => readFileSync(join(ROOT, f), "utf8");

describe("vérification des types du moteur", () => {
  it("chaque fichier commence par // @ts-check, sans l'éteindre plus bas", () => {
    expect(
      suivis().filter((f) => !texte(f).startsWith("// @ts-check")),
    ).toEqual([]);
    expect(suivis().filter((f) => /@ts-nocheck/.test(texte(f)))).toEqual([]);
  });

  it("jsconfig.json fait bien vérifier ces fichiers par svelte-check", () => {
    const c = JSON.parse(readFileSync(join(ROOT, "jsconfig.json"), "utf8"));
    expect(c.compilerOptions.allowJs).toBe(true);
    expect(c.include).toContain("src/**/*.js");
  });

  // Sinon `npx svelte-check` prend la dernière version à chaque CI : une
  // sortie de svelte-check ou de TypeScript peut casser la CI sans changement
  it("svelte-check et typescript sont figés dans package.json", () => {
    const p = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    for (const nom of ["svelte-check", "typescript"])
      expect(p.devDependencies[nom]).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
