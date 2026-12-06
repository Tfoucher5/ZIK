import { describe, it, expect } from "vitest";
import { togglePage } from "../selection.js";

describe("Choisir toute la page", () => {
  it("page toute cochée : tout se décoche, pas seulement la première ligne", () => {
    const s = new Set(["a", "b", "c", "x"]);
    togglePage(s, ["a", "b", "c"]);
    expect([...s]).toEqual(["x"]);
  });
  it("une ligne manque : toute la page se coche", () => {
    const s = new Set(["a"]);
    togglePage(s, ["a", "b"]);
    expect([...s].sort()).toEqual(["a", "b"]);
  });
  it("page vide : rien ne bouge", () => {
    const s = new Set(["x"]);
    togglePage(s, []);
    expect([...s]).toEqual(["x"]);
  });
});
