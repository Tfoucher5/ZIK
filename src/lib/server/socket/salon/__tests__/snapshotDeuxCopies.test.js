import { describe, it, expect, beforeEach, vi } from "vitest";

// En prod, server.js et le build SvelteKit chargent chacun leur copie de
// snapshot.js : seul globalThis leur est commun
const base = new Map();
const enVol = [];
const lectures = [];
let effacementLent = false;
vi.mock("../../../config.js", () => ({
  supabase: {},
  getAdminClient: () => ({
    schema: () => ({
      rpc: async (fn, a) => {
        if (fn === "save_salon_snapshot") base.set(a.p_code, a.p_data);
        else if (fn === "delete_salon_snapshot") {
          if (effacementLent) await new Promise((r) => enVol.push(r));
          base.delete(a.p_code);
        } else if (fn === "load_salon_snapshot") {
          lectures.push(a.p_code);
          await new Promise((r) => setTimeout(r, 0));
          const data = base.get(a.p_code);
          return { data: data ? [{ data }] : [], error: null };
        }
        return { data: null, error: null };
      },
    }),
  }),
}));

const copie = async () => {
  vi.resetModules();
  return import("../snapshot.js");
};
const socketIo = await copie();
const http = await copie();
const { salonRooms } = await import("../../../state.js");
const { salonEnManche, nettoie } = await import("./snapshotHarness.js");

const io = {
  to: () => ({ emit: () => {} }),
  sockets: { adapter: { rooms: new Map() }, sockets: new Map() },
};

beforeEach(() => {
  base.clear();
  enVol.length = 0;
  lectures.length = 0;
  effacementLent = false;
  for (const k of Object.keys(salonRooms)) delete salonRooms[k];
});

describe("deux copies de snapshot.js (socket et HTTP)", () => {
  it("un salon fermé côté socket ne renaît pas par GET /api/salon", async () => {
    expect(http).not.toBe(socketIo);
    const salon = salonEnManche();
    await socketIo.saveSnapshot(salon);
    effacementLent = true;
    const drop = socketIo.dropSnapshot(salon.code, salon);
    const reprise = http.restoreSalon(salon.code, io, {});
    await new Promise((r) => setTimeout(r, 5));
    enVol.splice(0).forEach((r) => r());
    await Promise.all([drop, reprise]);
    expect(salonRooms[salon.code]).toBeUndefined();
    nettoie(salon);
  });

  it("un écran et un téléphone qui reviennent ensemble : une seule lecture", async () => {
    const salon = salonEnManche();
    await socketIo.saveSnapshot(salon);
    nettoie(salon);
    await Promise.all([
      socketIo.restoreSalon(salon.code, io, {}),
      http.restoreSalon(salon.code, io, {}),
    ]);
    expect(lectures.filter((c) => c === salon.code)).toHaveLength(1);
    nettoie(salonRooms[salon.code]);
  });

  // En dernier : après le SIGTERM, plus aucune sauvegarde ne part
  it("après le gel du SIGTERM, l'autre copie n'écrit plus", async () => {
    const salon = salonEnManche();
    await socketIo.freezeAndSaveAll();
    base.clear();
    expect(await http.saveSnapshot(salon)).toBeNull();
    expect(base.size).toBe(0);
    nettoie(salon);
  });
});
