// @ts-check
// Admin › Réparer : chiffres des puces et problèmes restés derrière la liste.
// La liste s'arrête aux plus signalés ; les totaux du serveur, quand il les
// donne, disent combien il y en a vraiment.

/**
 * @param {{ kind: string }[] | null} issues
 * @param {Record<string, number> | null} totals
 * @param {string} kind « all » ou un type
 */
export function issueTally(issues, totals, kind) {
  const list = issues ?? [];
  const counts =
    totals ??
    list.reduce(
      (c, i) => ({ ...c, all: c.all + 1, [i.kind]: (c[i.kind] ?? 0) + 1 }),
      /** @type {Record<string, number>} */ ({ all: 0 }),
    );
  const shown = list.filter((i) => kind === "all" || i.kind === kind).length;
  return { counts, hidden: Math.max(0, (counts[kind] ?? 0) - shown) };
}

/** @param {number} n */
export const hiddenText = (n) =>
  n === 1
    ? "1 autre attend derrière les plus signalés : il apparaîtra au fil des réparations."
    : `${n} autres attendent derrière les plus signalés : ils apparaîtront au fil des réparations.`;
