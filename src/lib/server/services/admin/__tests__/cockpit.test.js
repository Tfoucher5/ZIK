import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  tables: {},
  reads: 0,
  fail: false,
  salons: {},
  live: {},
}));

function query(table) {
  const eqs = [];
  const q = {
    select: () => q,
    eq: (k, v) => (eqs.push([k, v]), q),
    in: () => q,
    gte: () => q,
    order: () => q,
    range: async () => {
      m.reads++;
      if (m.fail) return { data: null, error: new Error("base injoignable") };
      const rows = (m.tables[table] ?? []).filter((r) =>
        eqs.every(([k, v]) => !(k in r) || r[k] === v),
      );
      return { data: rows, error: null };
    },
  };
  return q;
}
vi.mock("../../../config.js", () => ({
  getAdminClient: () => ({ from: query, schema: () => ({ from: query }) }),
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
  m.fail = false;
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
  it("ne compte pas les comptes admin, ni leurs soirées ni leur abonnement", async () => {
    m.tables.profiles = [
      { id: "admin", role: "super_admin" },
      { id: "h", role: "player" },
    ];
    m.tables.games.push(
      {
        host_id: "admin",
        player_count: 5,
        started_at: iso(2),
        ended_at: iso(2),
      },
      {
        host_id: "admin",
        player_count: 3,
        started_at: iso(3),
        ended_at: iso(3),
      },
    );
    m.tables.pro_subscriptions.push({
      user_id: "admin",
      plan: "yearly",
      status: "active",
      current_period_end: iso(-200),
    });
    const s = await cockpitStats(7, NOW);
    expect(s.vision.success.value).toBe(1);
    expect(s.vision.loyal.value).toBe(1);
    expect(s.vision.paying).toEqual({ value: 1, pro: 0, passes: 1 });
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

describe("cockpitStats, base injoignable", () => {
  it("rend les derniers chiffres lus, sinon null", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    m.fail = true;
    expect(await cockpitStats(30, NOW)).toBeNull();
    m.fail = false;
    const ok = await cockpitStats(7, NOW);
    m.fail = true;
    expect(await cockpitStats(7, NOW + 10 * 60_000)).toBe(ok);
  });
});

describe("liveSalons", () => {
  it("met d'abord la soirée qui appelle, puis la plus peuplée", () => {
    Object.assign(m.salons, { A: {}, B: {}, C: {}, D: {} });
    m.live = {
      A: { code: "A", phones: 3, support: null },
      B: { code: "B", phones: 9, support: null },
      C: { code: "C", phones: 1, support: { open: true, requestedAt: 5 } },
      D: { code: "D", phones: 0, support: { open: true, requestedAt: null } },
    };
    const list = liveSalons();
    expect(list.map((s) => s.code)).toEqual(["C", "B", "A", "D"]);
    expect(list[0].calling).toBe(true);
    // L'admin a écrit le premier : pas un appel
    expect(list[3].calling).toBe(false);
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
