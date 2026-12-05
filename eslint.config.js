import js from "@eslint/js";
import svelte from "eslint-plugin-svelte";
import prettier from "eslint-config-prettier";
import globals from "globals";

/** @type {import('eslint').Linter.Config[]} */
export default [
  js.configs.recommended,
  ...svelte.configs["flat/recommended"],
  prettier,
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      "no-unused-vars": "warn", // Ça devient un avertissement, plus une erreur bloquante
      "no-empty": "warn", // Pour tes blocs vides {}
      "svelte/no-navigation-without-resolve": "off", // On désactive le check des liens href
      "svelte/require-each-key": "warn", // On prévient mais on bloque pas
      "svelte/no-unused-svelte-ignore": "off",
    },
  },
  {
    files: ["src/**/*.{js,svelte}"],
    ignores: [
      "src/lib/data/**",
      // À découper
      "src/lib/components/salon/__tests__/chronoEcrans.test.js",
      "src/lib/server/socket/salon/__tests__/queue.test.js",
      "src/lib/server/services/health/__tests__/probes.test.js",
      "src/lib/server/services/music/__tests__/playlistLoad.test.js",
      "src/lib/server/services/health/__tests__/status.test.js",
    ],
    rules: {
      "max-lines": [
        "error",
        { max: 300, skipBlankLines: false, skipComments: false },
      ],
    },
  },
  // Le code serveur (clés, client admin) ne part jamais dans le navigateur
  {
    files: [
      "**/*.svelte",
      "src/lib/client/**",
      "src/lib/components/**",
      "src/lib/shared/**",
    ],
    // Un test peut comparer au code serveur : il ne part pas dans le navigateur
    ignores: ["**/__tests__/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^#lib/server(/|$)|^(\\.{1,2}/)+(.*/)?server(/|$)",
              message:
                "Code serveur interdit côté navigateur : passer par une route ou un socket.",
            },
          ],
        },
      ],
    },
  },
  {
    ignores: ["build/", ".svelte-kit/", "dist/"],
  },
];
