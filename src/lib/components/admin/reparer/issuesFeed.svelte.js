// Liste de Réparer › Signalements : une réponse d'une vue quittée entre-temps
// est ignorée, une panne réseau devient un message, un nouvel essai repart du
// chargement.

const LOST = "Chargement impossible.";

export class IssuesFeed {
  issues = $state(null);
  totals = $state(null);
  err = $state("");
  #seq = 0;

  constructor(fetcher = (url) => fetch(url)) {
    this.fetcher = fetcher;
  }

  async #get(url) {
    try {
      const r = await this.fetcher(url);
      return { ok: r.ok, d: await r.json().catch(() => ({})) };
    } catch {
      return { ok: false, d: {} };
    }
  }

  async load(view, token) {
    if (!token) return;
    const turn = ++this.#seq;
    this.issues = null;
    this.totals = null;
    this.err = "";
    const { ok, d } = await this.#get(
      `/api/admin/issues?status=${view}&token=${encodeURIComponent(token)}`,
    );
    if (turn !== this.#seq) return;
    if (!ok) {
      this.err = d.error || LOST;
      return;
    }
    this.issues = d.issues ?? [];
    this.totals = d.counts ?? null;
  }
}
