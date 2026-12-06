import { describe, it, expect, vi } from "vitest";
import { render } from "svelte/server";

vi.mock("$app/navigation", () => ({ invalidateAll: vi.fn() }));
const { default: SoundDesk } = await import("../SoundDesk.svelte");
const { default: DeskQueue } = await import("../DeskQueue.svelte");
const { default: CandidateRow } = await import("../CandidateRow.svelte");

const cand = (id, o = {}) => ({
  deezer_id: id,
  title: "Tchikita",
  artist: "JuL",
  score: 98,
  reasons: ["même ISRC"],
  has_preview: true,
  ...o,
});
const track = (i, o = {}) => ({
  id: `t${i}`,
  title: `Titre ${i}`,
  artist: "JuL",
  issues: [],
  candidates: [cand("1"), cand("2", { score: 71 })],
  ...o,
});
const text = (html) =>
  html
    .replace(/<!--[^]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ");

describe("poste du son, rendu", () => {
  it("titre en grand, rang dans la file, candidats et actions", () => {
    const t = text(
      render(SoundDesk, {
        props: {
          tracks: [
            track(1, { issues: [{ count: 3, note: "pas la bonne" }] }),
            track(2),
          ],
        },
      }).body,
    );
    expect(t).toContain("Titre 1 / 2 · signalé");
    expect(t).toContain("Signalé ×3 : « pas la bonne ».");
    expect(t).toContain("son actuel : aucun");
    expect(t).toContain("98");
    expect(t).toContain("Valider · suivant");
    expect(t).toContain("Passer");
    expect(t).toContain("0 / 2 traités");
  });

  it("file vide : fin du travail", () => {
    const t = text(render(SoundDesk, { props: { tracks: [] } }).body);
    expect(t).toContain("Tout est fait dans cette file.");
    expect(t).not.toContain("Valider");
  });

  it("titre sans candidat : rien à valider", () => {
    const html = render(SoundDesk, {
      props: { tracks: [track(1, { candidates: [] })] },
    }).body;
    expect(text(html)).toContain("Rien trouvé sur Deezer");
    expect(html).toMatch(/<button class="a-btn go[^>]*disabled/);
  });
});

describe("bac des titres", () => {
  it("le premier est en cours, la raison de chacun, le reste compté", () => {
    const queue = [
      track(1, { issues: [{ count: 2 }] }),
      track(2),
      track(3, { candidates: [cand("1", { score: 71 })] }),
      ...Array.from({ length: 6 }, (_, i) => track(i + 4)),
    ];
    const html = render(DeskQueue, {
      props: { queue, done: 3, total: 12 },
    }).body;
    const t = text(html);
    expect(html.match(/aria-current="true"/g)).toHaveLength(1);
    expect(t).toContain("JuL · signalé 2×");
    expect(t).toContain("JuL · candidat sûr");
    expect(t).toContain("JuL · pas de son");
    expect(t).toContain("et 2 autres");
    expect(t).toContain("3 / 12 traités");
    expect(html).toContain("width: 25%");
  });
});

describe("candidat", () => {
  const row = (o) =>
    render(CandidateRow, {
      props: { n: 2, onselect() {}, ontoggle() {}, ...o },
    }).body;

  it("choisi : écoute en clair, score en grand", () => {
    const t = text(row({ cand: cand("1"), selected: true, playing: false }));
    expect(t).toContain("98");
    expect(t).toContain("sûr");
    expect(t).toContain("Écoute");
  });

  it("en lecture : stop ; sans extrait : bouton coupé", () => {
    expect(
      text(row({ cand: cand("1"), selected: true, playing: true })),
    ).toContain("Arrêter");
    expect(
      row({
        cand: cand("1", { has_preview: false }),
        selected: false,
        playing: false,
      }),
    ).toMatch(/class="play[^"]*"[^>]*disabled/);
  });
});
