// Sélection des titres de la page : « Choisir toute la page » coche tout si
// une ligne manque, sinon décoche toute la page. Le reste de la sélection
// (autres pages, autres filtres) ne bouge pas.
export function togglePage(selected, ids) {
  const allOn = ids.length > 0 && ids.every((id) => selected.has(id));
  for (const id of ids) {
    if (allOn) selected.delete(id);
    else selected.add(id);
  }
}
