import { describe, it, expect, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const PULSE = {
  activation_cohort: 40,
  activation_played: 30,
  return_cohort: 20,
  return_back: 5,
  salon_guests: 100,
  salon_invite_hosts: 4,
  visits: 200,
  visits_social: 30,
};

vi.mock("#lib/server/middleware/auth.js", () => ({
  requireAdminToken: async () => ({ id: "admin" }),
}));
const ROWS = {
  profiles: [{ id: "theo" }],
  daily_results: [
    { user_id: "theo", attempts: 1, won: true },
    { user_id: "lea", attempts: 3, won: true },
    { user_id: "max", attempts: 6, won: false },
  ],
};

const from = (table) => {
  let rows = ROWS[table] ?? [];
  const q = {
    select: () => q,
    eq: (col, val) => {
      if (table === "profiles" && !(col === "role" && val === "super_admin"))
        rows = [];
      return q;
    },
    maybeSingle: async () => ({ data: null, error: null }),
    then: (ok) => ok({ data: rows, error: null }),
  };
  return q;
};

vi.mock("#lib/server/config.js", () => ({
  getAdminClient: () => ({
    from,
    schema: () => ({
      rpc: async (name) => ({
        data: name === "admin_pulse" ? [PULSE] : [],
        error: null,
      }),
      from,
    }),
  }),
}));

const { GET } = await import("../+server.js");

function lastFunctionSql(name) {
  const dir = "supabase/migrations";
  const re = new RegExp(`create (or replace )?function ops\\.${name}\\(`);
  const file = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .reverse()
    .find((f) => re.test(readFileSync(join(dir, f), "utf8")));
  const sql = readFileSync(join(dir, file), "utf8");
  return sql.slice(sql.search(re)).split(/\n\$\$;/)[0];
}

const lastPulseSql = () => lastFunctionSql("admin_pulse");

function lastViewSql(name) {
  const dir = "supabase/migrations";
  const re = new RegExp(`create (or replace )?view ops\\.${name}\\b`);
  const file = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort()
    .reverse()
    .find((f) => re.test(readFileSync(join(dir, f), "utf8")));
  const sql = readFileSync(join(dir, file), "utf8");
  return sql.slice(sql.search(re)).split(/;\n/)[0];
}

function lastPulseColumns() {
  const cols = lastPulseSql().match(
    /function ops\.admin_pulse[^]*?returns table\(([^)]*)\)/,
  )[1];
  return cols.split(",").map((c) => c.trim().split(" ")[0]);
}

describe("GET /api/admin/pulse", () => {
  it("lit seulement des colonnes que la dernière ops.admin_pulse rend", () => {
    const src = readFileSync(
      "src/routes/(site)/api/admin/pulse/+server.js",
      "utf8",
    );
    const read = [...src.matchAll(/\bp\.(\w+)/g)].map((m) => m[1]);
    expect(read.length).toBeGreaterThan(0);
    expect(lastPulseColumns()).toEqual(expect.arrayContaining(read));
    expect(lastPulseColumns()).toEqual(Object.keys(PULSE));
  });

  it("les comptes admin ne comptent ni comme inscrits, ni comme joueurs, ni comme hôtes", () => {
    const sql = lastPulseSql();
    expect(sql).toMatch(
      /staff as \(\s*select id from public\.profiles where role = 'super_admin'/,
    );
    const cte = (name) =>
      sql.match(new RegExp(`\\b${name} as \\(([^]*?)\\n  \\)`))[1];
    expect(cte("signups")).toMatch(/id not in \(select id from staff\)/);
    expect(cte("first_play")).toMatch(
      /user_id not in \(select id from staff\)/,
    );
    expect(cte("salons")).toMatch(/host_id not in \(select id from staff\)/);
  });

  it("les 4 courbes des 7 derniers jours écartent les comptes admin", () => {
    const staff =
      /not in \(\s*select id from public\.profiles where role = 'super_admin'/;
    expect(lastFunctionSql("admin_signups_per_day")).toMatch(
      /p\.role is distinct from 'super_admin'/,
    );
    expect(lastFunctionSql("admin_active_players_per_day")).toMatch(
      new RegExp(`gp\\.user_id ${staff.source}`),
    );
    expect(lastFunctionSql("admin_active_players_per_day")).toMatch(
      new RegExp(`g\\.host_id ${staff.source}`),
    );
    expect(lastFunctionSql("admin_games_per_day")).toMatch(
      new RegExp(`g\\.host_id ${staff.source}`),
    );
    expect(lastFunctionSql("admin_zikle_per_day")).toMatch(
      new RegExp(`dr\\.user_id ${staff.source}`),
    );
  });

  it("l'audience, la répartition et les cohortes écartent les comptes admin", () => {
    expect(lastViewSql("admin_user_activity")).toMatch(
      /where a\.user_id not in \(\s*select id from public\.profiles where role = 'super_admin'/,
    );
    expect(lastViewSql("admin_user_activity")).toMatch(
      /security_invoker = true/,
    );
    expect(lastFunctionSql("admin_retention_cohorts")).toMatch(
      /p\.role is distinct from 'super_admin'/,
    );
  });

  it("le Zikle du jour ne compte pas les parties des comptes admin", async () => {
    const r = await GET({
      url: new URL("http://x/api/admin/pulse?token=t&days=90"),
    });
    const d = await r.json();
    expect(d.zikle.total).toBe(2);
    expect(d.zikle.buckets.map((b) => b.n)).toEqual([0, 1, 0, 0, 1]);
  });

  it("calcule les objectifs depuis le pouls, sans étoile polaire", async () => {
    const r = await GET({
      url: new URL("http://x/api/admin/pulse?token=t&days=7"),
    });
    const d = await r.json();
    expect(d.goals.activation).toMatchObject({ n: 30, of: 40, target: 60 });
    expect(d.goals.social).toMatchObject({ n: 30, of: 200 });
    expect(JSON.stringify(d)).not.toMatch(/north/);
  });
});
