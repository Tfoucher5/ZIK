import { describe, it, expect } from "vitest";
import { OCCASIONS } from "../salonSetupSeo.js";
import { findTheme } from "../../../../data/blindTestThemes.js";

describe("OCCASIONS de /salon", () => {
  it("chaque slug d'OCCASIONS est un thème /blind-test", () => {
    for (const [slug] of OCCASIONS) expect(findTheme(slug), slug).toBeTruthy();
  });
});
