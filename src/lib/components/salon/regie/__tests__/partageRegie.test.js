import { describe, it, expect } from "vitest";
import { render } from "svelte/server";
import TabSettings from "../TabSettings.svelte";

const props = (pro) => ({
  settings: {
    maxRounds: 10,
    roundDuration: 30,
    answerMode: "free",
    sharePlaylists: true,
  },
  phase: "lobby",
  round: 0,
  pro,
  mediaCheck: null,
  onSet() {},
  onSound() {},
  onRenameTeam() {},
  onUpsell() {},
  onOpenPlaylists() {},
  onClose() {},
});

describe("régie : partage des playlists avec les joueurs", () => {
  it("soirée gratuite : le réglage est là", () => {
    expect(render(TabSettings, { props: props(false) }).body).toMatch(
      /Les joueurs peuvent reprendre mes playlists publiques/,
    );
  });

  it("soirée Pro : pas d'invitation, donc pas de réglage", () => {
    expect(render(TabSettings, { props: props(true) }).body).not.toMatch(
      /reprendre mes playlists publiques/,
    );
  });
});
