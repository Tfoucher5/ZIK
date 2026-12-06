import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({ tables: {}, reads: 0, salons: {}, live: {} }));

function query(table) {
  const q = {
    select: () => q,
    eq: () => q,
    in: () => q,
    gte: () => q,
    order: () => q,
    range: async () => {
      m.reads++;
      return { data: m.tables[table] ?? [], error: null };
    },
  };
  return q;
}
vi.mock("../../../config.js", () => ({
  getAdminClient: () => ({ schema: () => ({ from: query }) }),
}));
vi.mock("../../../state.js", () => ({ salonRooms: m.salons }));
vi.mock("../../../socket/salon/admin.js", () => ({
  salonLiveState: (code) => m.live[code] ?? null,
}));
vi.mock("../../health/monitor.js", () => ({
  healthState: () => ({
    probes: { site: { level: "ok" }, deezer: { level: "suspect" } },
  }),
}));

const { cockpitStats, liveSalons, servicesState, resetCockpitCache } =
  await import("../cockpit.js");

const NOW = Date.parse("2026-12-06T20:00:00Z");
const iso = (daysAgo) => new Date(NOW - daysAgo * 864e5).toISOString();

beforeEach(() => {
  resetCockpitCache();
  m.reads = 0;
  m.tables = {
    games: [
      { host_id: "h", player_count: 4, started_at: iso(1), ended_at: iso(1) },
      { host_id: "h", player_count: 2, started_at: iso(12), ended_at: iso(12) },
    ],
    pro_subscriptions: [
      { plan: "night", status: "active", updated_at: iso(1) },
    ],
    events: [
      { name: "soiree_creee", props: {} },
      { name: "premiere_musique", props: { ms: 30000 } },
    ],
  };
  for (const k of Object.keys(m.salons)) delete m.salons[k];
  m.live = {};
});

describe("cockpitStats", () => {
  it("assemble les 3 chiffres, le parcours, les heures et le créneau", async () => {
    const s = await cockpitStats(7, NOW);
    expect(s.vision.success).toMatchObject({ value: 1, previous: 1 });
    expect(s.vision.loyal.value).toBe(1);
    expect(s.vision.paying).toEqual({ value: 1, pro: 0, passes: 1 });
    expect(s.funnel.steps[0].n).toBe(1);
    expect(s.funnel.firstMusicMs).toBe(30000);
    expect(s.heat).toHaveLength(7);
    expect(s.calm.from).toBeGreaterThanOrEqual(9);
  });
  it("garde le résultat 5 minutes", async () => {
    await cockpitStats(7, NOW);
    const reads = m.reads;
    await cockpitStats(7, NOW + 60_000);
    expect(m.reads).toBe(reads);
    await cockpitStats(7, NOW + 6 * 60_000);
    expect(m.reads).toBeGreaterThan(reads);
  });
});

describe("liveSalons", () => {
  it("met d'abord la soirée qui appelle, puis la plus peuplée", () => {
    Object.assign(m.salons, { A: {}, B: {}, C: {}, D: {} });
    m.live = {
      A: { code: "A", phones: 3, support: null },
      B: { code: "B", phones: 9, support: null },
      C: { code: "C", phones: 1, support: { open: true, requestedAt: 5 } },
    };
    const list = liveSalons();
    expect(list.map((s) => s.code)).toEqual(["C", "B", "A"]);
    expect(list[0].calling).toBe(true);
  });
});

describe("servicesState", () => {
  it("donne un niveau par service, inconnu si la sonde n'a pas tourné", () => {
    const s = servicesState();
    expect(s.find((x) => x.key === "site").level).toBe("ok");
    expect(s.find((x) => x.key === "deezer").level).toBe("suspect");
    expect(s.find((x) => x.key === "db").level).toBe("unknown");
  });
});
