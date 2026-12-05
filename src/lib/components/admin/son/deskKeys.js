// Touches du poste du son. Entrée et Espace gardent leur rôle sur un lien ou
// un bouton au focus, et rien ne part quand une fenêtre (Ctrl+K) est ouverte.

const FIELD = 'input, textarea, select, [contenteditable="true"]';
const ACTIVE = `a[href], button, summary, [role="button"], [role="link"], ${FIELD}`;
const MODAL = 'dialog[open], [aria-modal="true"]';

/** Applique la touche au poste ; true si elle a servi. */
export function deskKey(e, desk, doc = globalThis.document) {
  const target = e.target;
  if (target?.closest?.(FIELD) || doc?.querySelector?.(MODAL)) return false;
  if (e.altKey || e.repeat) return false;
  const k = e.key.toLowerCase();
  if (e.ctrlKey || e.metaKey) {
    if (k !== "z" || e.shiftKey) return false;
    desk.undo();
    return true;
  }
  if ((k === "enter" || k === " ") && target?.closest?.(ACTIVE)) return false;
  // Chiffre lu sur la touche (AZERTY : sans Maj), ou sur le pavé numérique
  const digit = /^(?:Digit|Numpad)([1-6])$/.exec(e.code ?? "")?.[1];
  if (digit || /^[1-6]$/.test(k)) desk.select(Number(digit ?? k) - 1);
  else if (k === " ") desk.toggle();
  else if (k === "enter") desk.choose();
  else if (k === "s") desk.skip();
  else if (k === "i") desk.ignore();
  else if (k === "arrowdown") desk.move(1);
  else if (k === "arrowup") desk.move(-1);
  else return false;
  return true;
}
