import { describe, it, expect } from "vitest";
import { prepSummary } from "../soundPrep.js";

describe("compte rendu de la préparation des sons", () => {
  it("dit chaque issue en mots", () => {
    expect(prepSummary({ prepared: 0, found: 0, stopped: "empty" })).toBe(
      "Rien à préparer.",
    );
    expect(prepSummary({ prepared: 0, found: 0, stopped: "busy" })).toBe(
      "Une préparation est déjà en cours.",
    );
    expect(prepSummary({ prepared: 40, found: 31, stopped: null })).toBe(
      "Préparés : 40, avec candidats : 31.",
    );
    expect(prepSummary({ prepared: 3, found: 2, stopped: "playing" })).toBe(
      "Préparés : 3, avec candidats : 2, arrêté : une manche a commencé.",
    );
    expect(prepSummary({ prepared: 0, found: 0, stopped: "deezer" })).toBe(
      "Préparés : 0, avec candidats : 0, arrêté : Deezer ne répond pas.",
    );
  });
});
