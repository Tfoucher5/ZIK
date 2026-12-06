// Client Supabase simulé des tests du poste du son : chaque requête est notée
// (table, opération, filtres, valeur) et rend la réponse prévue pour
// « table:opération » dans m.res.
export function fakeSoundDb(m) {
  const query = (table) => {
    const q = { table, op: "select", filters: [], value: null };
    const answer = () => {
      m.log.push(q);
      const r = m.res[`${table}:${q.op}`];
      return typeof r === "function"
        ? r(q)
        : (r ?? { data: null, error: null });
    };
    for (const f of ["eq", "neq", "in"])
      q[f] = (...a) => (q.filters.push([f, ...a]), q);
    q.select = (cols) => ((q.cols = cols), q);
    q.update = (v) => ((q.op = "update"), (q.value = v), q);
    q.maybeSingle = async () => answer();
    q.then = (ok, ko) => Promise.resolve(answer()).then(ok, ko);
    return q;
  };
  return {
    getAdminClient: () => ({
      schema: () => ({
        from: query,
        rpc: (name, args) => {
          m.rpc.push([name, args]);
          const r = m.res[`rpc:${name}`] ?? { data: [], error: null };
          return name === "sound_desk_counts"
            ? { maybeSingle: async () => r }
            : Promise.resolve(r);
        },
      }),
    }),
  };
}
