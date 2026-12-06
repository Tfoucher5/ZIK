import { describe, it, expect } from "vitest";
import {
  scoreLabel,
  duration,
  currentSound,
  issueText,
  deskTitle,
  queueReason,
  deskLeft,
} from "../soundDesk.js";

describe("textes du poste du son", () => {
  it("étiquette du score", () => {
    expect(scoreLabel(98)).toBe("sûr");
    expect(scoreLabel(90)).toBe("sûr");
    expect(scoreLabel(89)).toBe("à écouter");
    expect(scoreLabel(60)).toBe("à écouter");
    expect(scoreLabel(59)).toBe("douteux");
  });

  it("durée", () => {
    expect(duration(221)).toBe("3:41");
    expect(duration(65)).toBe("1:05");
    expect(duration(null)).toBe("");
    expect(duration(0)).toBe("");
  });

  it("son actuel du titre", () => {
    expect(currentSound({ youtube_id: "x" })).toBe("vidéo YouTube épinglée");
    expect(currentSound({ video_cache_id: "x" })).toBe(
      "vidéo YouTube trouvée seule",
    );
    expect(currentSound({ deezer_id: "1" })).toBe("extrait Deezer");
    expect(currentSound({})).toBe("aucun");
  });

  it("signalements en une phrase", () => {
    expect(issueText([])).toBe("");
    expect(
      issueText([
        { count: 2, note: null },
        { count: 1, note: "pas la bonne chanson" },
      ]),
    ).toBe("Signalé ×3 : « pas la bonne chanson ».");
    expect(issueText([{ count: 1 }])).toBe("Signalé ×1.");
  });

  it("titre de la page selon la file", () => {
    expect(deskTitle("reported", 12)).toBe("12 titres à remettre en état");
    expect(deskTitle("nosound", 1)).toBe("1 titre à remettre en état");
    expect(deskTitle("sure", 1234)).toBe("1\u202f234 sons à confirmer");
    expect(deskTitle("sure", 0)).toBe("Rien à reprendre ici");
    expect(deskTitle("reported", undefined)).toBe("Rien à reprendre ici");
  });

  it("raison d'un titre dans le bac", () => {
    const c = (score) => ({ candidates: [{ score }] });
    expect(queueReason({ issues: [{ count: 2 }, {}], ...c(98) })).toBe(
      "signalé 3×",
    );
    expect(queueReason({ issues: [], ...c(90) })).toBe("candidat sûr");
    expect(queueReason({ issues: [], ...c(89) })).toBe("pas de son");
    expect(queueReason({ issues: [], candidates: [] })).toBe("pas de son");
  });

  it("ce qui reste à mesure des choix", () => {
    expect(deskLeft(12, 12, 0)).toBe(12);
    expect(deskLeft(12, 12, 5)).toBe(7);
    expect(deskLeft(14, 12, 12)).toBe(0);
    expect(deskLeft(412, 50, 50)).toBe(362);
    expect(deskLeft(3, 50, 60)).toBe(0);
    expect(deskLeft(undefined, 0, 0)).toBe(0);
  });
});
