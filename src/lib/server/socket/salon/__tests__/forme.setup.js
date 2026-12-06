import { beforeEach, onTestFinished, expect } from "vitest";
import { undeclared } from "../shape.js";

// Chargé avant chaque fichier de test (vitest.config.js) : tout salon posé
// dans salonRooms pendant un test, par le moteur ou par le test, ne doit avoir
// à la fin que des champs déclarés dans shape.js, même s'il a été retiré
const vus = new Set();
globalThis.__zik_salonRooms = new Proxy(globalThis.__zik_salonRooms ?? {}, {
  set(rooms, code, salon) {
    if (salon && typeof salon === "object") vus.add(salon);
    rooms[code] = salon;
    return true;
  },
});

beforeEach(() => {
  vus.clear();
  onTestFinished(() => {
    const hors = [...vus].flatMap(undeclared);
    vus.clear();
    expect(hors).toEqual([]);
  });
});
