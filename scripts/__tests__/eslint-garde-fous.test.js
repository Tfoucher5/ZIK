import { describe, it, expect } from "vitest";
import { ESLint } from "eslint";
import { fileURLToPath } from "url";

const eslint = new ESLint({
  cwd: fileURLToPath(new URL("../..", import.meta.url)),
});
const regles = async (code, filePath) =>
  (await eslint.lintText(code, { filePath }))[0].messages.map((m) => m.ruleId);

const svelte = (imp) =>
  `<script>\n  import x from "${imp}";\n  x();\n</script>\n`;

describe("frontière navigateur / serveur", () => {
  it.each([
    ["#lib/server/config.js", "src/lib/components/salon/Faux.svelte"],
    ["#lib/server", "src/routes/faux/+page.svelte"],
    ["../../server/config.js", "src/lib/components/salon/Faux.svelte"],
  ])("%s refusé dans %s", async (imp, f) => {
    expect(await regles(svelte(imp), f)).toContain("no-restricted-imports");
  });

  it.each([
    ["../server/config.js", "src/lib/client/faux.js"],
    ["../server/services/admin/x.js", "src/lib/client/faux.js"],
    [
      "../../../server/config.js",
      "src/lib/components/salon/play/faux.svelte.js",
    ],
    ["../server/socket/salon/state.js", "src/lib/shared/faux.js"],
  ])("%s refusé dans %s", async (imp, f) => {
    const code = `import x from "${imp}";\nx();\n`;
    expect(await regles(code, f)).toContain("no-restricted-imports");
  });

  it("le partagé et le client restent permis", async () => {
    for (const imp of ["#lib/shared/fuzzy.js", "#lib/client/toast.svelte.js"]) {
      const r = await regles(
        svelte(imp),
        "src/lib/components/salon/Faux.svelte",
      );
      expect(r).not.toContain("no-restricted-imports");
    }
  });

  it("le serveur importe le serveur", async () => {
    const code = `import x from "../config.js";\nx();\n`;
    const f = "src/lib/server/services/faux.js";
    expect(await regles(code, f)).not.toContain("no-restricted-imports");
  });
});

describe("300 lignes au plus", () => {
  const long = (n) => "export let a = 0;\n" + "a++;\n".repeat(n - 1);

  it("un fichier source de 301 lignes est refusé", async () => {
    const f = "src/lib/components/salon/faux.js";
    expect(await regles(long(301), f)).toContain("max-lines");
    expect(await regles(long(300), f)).not.toContain("max-lines");
  });

  it("les données statiques échappent à la règle", async () => {
    const r = await regles(long(400), "src/lib/data/faux.js");
    expect(r).not.toContain("max-lines");
  });
});
