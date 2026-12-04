import { describe, it, expect } from "vitest";
import { render } from "svelte/server";
import Cgu from "../../../../routes/(site)/cgu/+page.svelte";
import Cgv from "../../../../routes/(site)/cgv/+page.svelte";
import Mentions from "../../../../routes/(site)/mentions-legales/+page.svelte";
import Confidentialite from "../../../../routes/(site)/confidentialite/+page.svelte";
import FaqSection from "../../docs/FaqSection.svelte";
import SalonSection from "../../docs/SalonSection.svelte";
import ProPay from "../../pro/ProPay.svelte";
import PlaylistsSection from "../../docs/PlaylistsSection.svelte";
import { SACEM } from "../../../data/proPlans.js";

const text = (C) =>
  render(C)
    .body.replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|\xa0/g, " ")
    .replace(/&#39;|&rsquo;/g, "'")
    .replace(/\s+/g, " ");

const PAGES = {
  Cgu,
  Cgv,
  Mentions,
  Confidentialite,
  FaqSection,
  SalonSection,
  ProPay,
  PlaylistsSection,
};

describe("textes sur la musique", () => {
  it.each(Object.entries(PAGES))("%s ne promet rien sur les droits", (_, C) => {
    expect(text(C)).not.toMatch(
      /libres? de droits?|sans (la )?SACEM|musique conforme/i,
    );
  });

  it.each([
    ["Cgu", Cgu],
    ["Mentions", Mentions],
  ])("%s dit les vraies sources et l'absence d'affiliation", (_, C) => {
    const t = text(C);
    expect(t).toMatch(/30 secondes fournis par Deezer/);
    expect(t).toMatch(/iTunes \(Apple\)/);
    expect(t).toMatch(/lecteur YouTube officiel/);
    expect(t).toMatch(/affilié à aucun artiste ni label/);
    expect(t).not.toMatch(/API YouTube/);
  });

  it("la CGV réserve la garantie au client professionnel et cite la SPRE", () => {
    const t = text(Cgv);
    expect(t).toMatch(/Le client professionnel garantit ZIK/);
    expect(t).toMatch(/SPRE/);
    expect(t).toMatch(/vidéomusiques/);
  });

  it("la confidentialité cite Deezer et Apple comme sources d'extraits", () => {
    const t = text(Confidentialite);
    expect(t).toMatch(/Deezer — extraits musicaux de 30 secondes/);
    expect(t).toMatch(/Apple \(iTunes\) — extraits de 30 secondes/);
  });

  it("la FAQ ne dit plus que les extraits viennent de YouTube", () => {
    expect(text(FaqSection)).not.toMatch(/via YouTube/);
  });

  it.each([
    ["guide ZIK Soirée", SalonSection],
    ["/pro", ProPay],
  ])("encart SACEM sur %s, sans montant écrit en dur", (_, C) => {
    expect(render(C).body).toContain(`href="${SACEM.href}"`);
    expect(text(C)).toContain(SACEM.texte);
    expect(text(C)).not.toMatch(/HT par an/);
  });
});
