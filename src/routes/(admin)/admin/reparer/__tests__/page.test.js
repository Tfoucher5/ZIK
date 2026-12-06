import { describe, it, expect, vi } from "vitest";
import { render } from "svelte/server";

vi.mock("$app/state", () => ({
  page: {
    url: new URL("http://x/admin/reparer"),
    route: { id: "/(admin)/admin/reparer" },
  },
}));
const { default: Page } = await import("../+page.svelte");

describe("/admin/reparer", () => {
  it("au chargement : titre neutre, vue « À faire » et « Tout » choisies", () => {
    const html = render(Page).body;
    expect(/<h1[^>]*>([^<]*)<\/h1>/.exec(html)?.[1]).toBe("Signalements");
    expect(html).toMatch(/aria-pressed="true"[^>]*>À faire/);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Tout/);
    expect(html).toContain("Chargement…");
  });
});
