import { describe, it, expect } from "vitest";
import { render } from "svelte/server";
import IssueRow from "../IssueRow.svelte";

const issue = (o = {}) => ({
  id: "i1",
  kind: "video",
  source: "host",
  status: "open",
  count: 5,
  note: "Vidéo illisible",
  context: { salon: "K7P2QX" },
  updated_at: new Date().toISOString(),
  resolved_at: new Date().toISOString(),
  track: { id: "t1", title: "Coupé", artist: "GP Explorer", cover_url: null },
  ...o,
});
const rendu = (props) =>
  render(IssueRow, { props: { onopen() {}, ...props } }).body;
const text = (html) =>
  html
    .replace(/<!--[^]*?-->/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

describe("IssueRow", () => {
  it("à faire : titre, type, qui et où, phrase, nombre en grand", () => {
    const html = rendu({ issue: issue() });
    const t = text(html);
    expect(t).toContain("Coupé");
    expect(t).toContain("GP Explorer");
    expect(t).toContain("Vidéo de soirée");
    expect(t).toContain("Hôte de soirée · salon K7P2QX");
    expect(t).toContain("« Vidéo illisible »");
    expect(t).toContain("×5");
    expect(html).toMatch(/class="row[^"]*hot/);
  });

  it("signalé une fois : pas de nombre ni d'alerte", () => {
    const html = rendu({ issue: issue({ count: 1, note: null, context: {} }) });
    expect(text(html)).not.toContain("×");
    expect(html).not.toMatch(/class="row[^"]*hot/);
  });

  it("pochette quand le titre en a une", () => {
    const html = rendu({
      issue: issue({
        track: { ...issue().track, cover_url: "https://x/c.jpg" },
      }),
    });
    expect(html).toContain('src="https://x/c.jpg"');
  });

  it("réglés : état à la place du nombre", () => {
    expect(
      text(rendu({ issue: issue({ status: "fixed" }), done: true })),
    ).toContain("réglé");
    const t = text(rendu({ issue: issue({ status: "ignored" }), done: true }));
    expect(t).toContain("ignoré");
    expect(t).not.toContain("×5");
  });
});
