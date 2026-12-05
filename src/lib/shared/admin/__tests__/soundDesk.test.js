import { describe, it, expect } from "vitest";
import { scoreLabel, duration, currentSound, issueText } from "../soundDesk.js";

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
    ).toBe("Signalé ×3 en soirée : « pas la bonne chanson ».");
    expect(issueText([{ count: 1 }])).toBe("Signalé ×1 en soirée.");
  });
});
