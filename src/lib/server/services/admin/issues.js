import { getAdminClient } from "../../config.js";

// Types permis par la contrainte track_issues_kind_check
const KINDS = ["video", "audio", "answer"];

// Admin › Réparer : la liste s'arrête aux 200 plus signalés, les puces
// montrent le vrai nombre de problèmes ouverts par type.
export async function openIssueCounts() {
  const counts = await Promise.all(
    KINDS.map(async (kind) => {
      const { count, error } = await getAdminClient()
        .schema("catalog")
        .from("track_issues")
        .select("id", { count: "exact", head: true })
        .eq("status", "open")
        .eq("kind", kind);
      if (error) throw error;
      return count ?? 0;
    }),
  );
  return Object.fromEntries([
    ["all", counts.reduce((a, b) => a + b, 0)],
    ...KINDS.map((k, i) => [k, counts[i]]),
  ]);
}
