import { describe, it, expect } from "vitest";
import {
  issueTally,
  hiddenText,
  issuesTitle,
  issuesHeader,
  issueWhere,
  ISSUE_KINDS,
  ISSUE_SOURCES,
} from "../issueTally.js";

const liste = (n, kind) => Array.from({ length: n }, () => ({ kind }));

describe("issueTally", () => {
  it("prend les vrais totaux du serveur, pas la liste tronquée", () => {
    const issues = liste(200, "video");
    const totals = { all: 412, video: 250, audio: 162, answer: 0 };
    expect(issueTally(issues, totals, "all")).toEqual({
      counts: totals,
      hidden: 212,
    });
    expect(issueTally(issues, totals, "video").hidden).toBe(50);
  });

  it("dit combien attendent quand aucun du type n'est dans la liste", () => {
    const totals = { all: 205, video: 200, audio: 0, answer: 5 };
    expect(issueTally(liste(200, "video"), totals, "answer").hidden).toBe(5);
  });

  it("sans totaux (vue Réglés, comptage en panne) compte la liste", () => {
    const issues = [...liste(3, "video"), ...liste(2, "audio")];
    expect(issueTally(issues, null, "all")).toEqual({
      counts: { all: 5, video: 3, audio: 2 },
      hidden: 0,
    });
    expect(issueTally(null, null, "audio")).toEqual({
      counts: { all: 0 },
      hidden: 0,
    });
  });

  it("accorde le texte au nombre", () => {
    expect(hiddenText(1)).toMatch(/^1 autre attend .* il apparaîtra/);
    expect(hiddenText(212)).toMatch(
      /^212 autres attendent .* ils apparaîtront/,
    );
  });
});

describe("textes de Réparer › Signalements", () => {
  it("titre selon la vue et le total", () => {
    expect(issuesTitle("open", null)).toBe("Signalements");
    expect(issuesTitle("open", 0)).toBe("Rien à réparer");
    expect(issuesTitle("open", 1)).toBe("1 problème à régler");
    expect(issuesTitle("open", 1421)).toBe("1 421 problèmes à régler");
    expect(issuesTitle("done", 12)).toBe("Réglés récemment");
  });

  it("lieu du signalement", () => {
    expect(issueWhere({ salon: "K7P2QX" })).toBe("salon K7P2QX");
    expect(issueWhere({ room: "abc" })).toBe("room");
    expect(issueWhere({})).toBe("");
    expect(issueWhere(null)).toBe("");
  });

  it("chaque type a son libellé, chaque source le sien", () => {
    expect(Object.keys(ISSUE_KINDS)).toEqual(["video", "audio", "answer"]);
    expect(ISSUE_SOURCES.host).toBe("Hôte de soirée");
  });
});

describe("en-tête de Réparer › Signalements", () => {
  const totals = { all: 421, video: 300, audio: 80, answer: 41 };
  const base = { view: "open", loaded: true, err: "", totals };

  it("liste chargée : total et vidéos à la chaîne", () => {
    expect(issuesHeader(base)).toEqual({
      title: "421 problèmes à régler",
      chain: "300 vidéos de soirée",
    });
    expect(issuesHeader({ ...base, totals: { all: 1, video: 1 } }).chain).toBe(
      "1 vidéo de soirée",
    );
    expect(issuesHeader({ ...base, totals: { all: 2, audio: 2 } }).chain).toBe(
      "",
    );
  });

  it("titre neutre : chargement, vue qui change, erreur, comptage raté", () => {
    const neutre = { title: "Signalements", chain: "" };
    expect(issuesHeader({ ...base, loaded: false })).toEqual(neutre);
    expect(issuesHeader({ ...base, err: "boom" })).toEqual(neutre);
    expect(issuesHeader({ ...base, totals: null })).toEqual(neutre);
  });

  it("réglés : pas de chiffre, pas de carte", () => {
    expect(issuesHeader({ ...base, view: "done" })).toEqual({
      title: "Réglés récemment",
      chain: "",
    });
  });
});
