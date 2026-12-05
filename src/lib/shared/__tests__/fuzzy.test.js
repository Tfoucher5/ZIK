import { describe, it, expect } from "vitest";
import { fuzzyFilter, rankedSearch } from "../fuzzy.js";

const items = [
  { artist: "Tiakola", title: "Meuda" },
  { artist: "Angèle", title: "Balance ton quoi" },
  { artist: "Stromae", title: "Alors on danse" },
];
const artists = (q) =>
  fuzzyFilter(items, q, ["artist", "title"]).map((t) => t.artist);

describe("fuzzyFilter", () => {
  it("renvoie la liste entière sans recherche", () => {
    expect(fuzzyFilter(items, "  ", ["artist"])).toBe(items);
  });
  it("tolère accents, fautes et ordre des mots", () => {
    expect(artists("angele")).toEqual(["Angèle"]);
    expect(artists("balanse")).toEqual(["Angèle"]);
    expect(artists("danse alors")).toEqual(["Stromae"]);
  });
  it("trouve encore un bout de mot", () => {
    expect(artists("kola")).toEqual(["Tiakola"]);
  });
  it("ne prend pas une recherche courte pour un sigle", () => {
    const list = [
      { artist: "Bigflo & Oli", title: "Dommage" },
      { artist: "Queen", title: "Bohemian Rhapsody" },
      { artist: "Nekfeu", title: "On verra" },
      { artist: "Noé Preszow", title: "À nous" },
    ];
    const hits = (q) =>
      fuzzyFilter(list, q, ["artist", "title"]).map((t) => t.artist);
    expect(hits("boh")).toEqual(["Queen"]);
    expect(hits("noe")).toEqual(["Noé Preszow"]);
  });
  it("ne renvoie rien sans correspondance", () => {
    expect(artists("zzz")).toEqual([]);
  });
});

describe("rankedSearch (Ctrl+K de l'admin)", () => {
  const list = [
    { artist: "PNL", title: "Au DD" },
    { artist: "JuL", title: "Bande organisée" },
    { artist: "JuL", title: "Tchikita" },
    { artist: "Tiakola", title: "Meuda" },
    { artist: "Aya Nakamura", title: "Djadja" },
  ];
  const find = rankedSearch(list, ["artist", "title"]);
  const titles = (q, n) => find(q, n).map((t) => t.title);

  it("fautes et mots dans le désordre : le bon titre en tête", () => {
    expect(titles("jul tchikita")[0]).toBe("Tchikita");
    expect(titles("tchikitta jull")[0]).toBe("Tchikita");
    expect(titles("djdja")[0]).toBe("Djadja");
  });
  it("un bout de mot, une limite, une recherche vide", () => {
    expect(titles("kola")).toEqual(["Meuda"]);
    expect(titles("jul", 1)).toHaveLength(1);
    expect(titles("  ")).toEqual([]);
    expect(titles("zzzz")).toEqual([]);
  });
});
