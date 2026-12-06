import { describe, it, expect, vi, beforeEach } from "vitest";
import { deskKey } from "../deskKeys.js";

const desk = {};
for (const f of [
  "select",
  "toggle",
  "choose",
  "skip",
  "ignore",
  "move",
  "undo",
])
  desk[f] = vi.fn();
const el = (match) => ({
  closest: (sel) => (match && sel.includes(match) ? {} : null),
});
const doc = (modal = false) => ({ querySelector: () => (modal ? {} : null) });
const key = (k, o = {}) =>
  deskKey({ key: k, target: el(o.on), ...o }, desk, doc(o.modal));

beforeEach(() => Object.values(desk).forEach((f) => f.mockReset()));

describe("clavier du poste du son", () => {
  it("chaque touche a son geste", () => {
    expect(key("3")).toBe(true);
    expect(desk.select).toHaveBeenCalledWith(2);
    key(" ");
    expect(desk.toggle).toHaveBeenCalled();
    key("Enter");
    expect(desk.choose).toHaveBeenCalled();
    key("s");
    key("I");
    expect(desk.skip).toHaveBeenCalled();
    expect(desk.ignore).toHaveBeenCalled();
    key("ArrowDown");
    key("ArrowUp");
    expect(desk.move.mock.calls).toEqual([[1], [-1]]);
  });

  it("AZERTY : la touche 1 sans Maj et le pavé numérique", () => {
    expect(key("&", { code: "Digit1" })).toBe(true);
    expect(key("End", { code: "Numpad4" })).toBe(true);
    expect(desk.select.mock.calls).toEqual([[0], [3]]);
    expect(key("é", { code: "Digit7" })).toBe(false);
  });

  it("Ctrl+Z et ⌘Z annulent ; Ctrl+K et Maj+Ctrl+Z non", () => {
    expect(key("z", { ctrlKey: true })).toBe(true);
    expect(key("z", { metaKey: true })).toBe(true);
    expect(desk.undo).toHaveBeenCalledTimes(2);
    expect(key("k", { ctrlKey: true })).toBe(false);
    expect(key("z", { ctrlKey: true, shiftKey: true })).toBe(false);
  });

  it("Entrée sur un lien ou un bouton : rien n'est validé", () => {
    expect(key("Enter", { on: "a[href]" })).toBe(false);
    expect(key("Enter", { on: "button" })).toBe(false);
    expect(key(" ", { on: "button" })).toBe(false);
    expect(desk.choose).not.toHaveBeenCalled();
    expect(desk.toggle).not.toHaveBeenCalled();
    expect(key("2", { on: "button" })).toBe(true);
  });

  it("champ de saisie, fenêtre ouverte, touche maintenue : rien", () => {
    expect(key("s", { on: "input" })).toBe(false);
    expect(key("Enter", { modal: true })).toBe(false);
    expect(key("1", { repeat: true })).toBe(false);
    expect(key("1", { altKey: true })).toBe(false);
    expect(key("x")).toBe(false);
    expect(Object.values(desk).every((f) => !f.mock.calls.length)).toBe(true);
  });
});
