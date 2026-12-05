import { paletteGroups, readRecent, remember } from "./palette.js";

const WAIT_MS = 150;

// État de Chercher : une requête au serveur par pause de frappe, seule la
// dernière réponse compte.
export class Palette {
  query = $state("");
  remote = $state(null);
  failed = $state(false);
  loading = $state(false);
  active = $state(0);
  recent = $state([]);
  #seq = 0;
  #timer = null;

  groups = $derived(
    this.query.trim()
      ? paletteGroups(this.query, this.remote)
      : this.recent.length
        ? [{ title: "Dernières fiches", items: this.recent }]
        : [],
  );
  items = $derived(this.groups.flatMap((g) => g.items));

  constructor(fetcher = fetch, storage = globalThis.localStorage) {
    this.fetcher = fetcher;
    this.storage = storage;
    this.recent = readRecent(storage);
  }

  type(q) {
    this.query = q;
    this.active = 0;
    clearTimeout(this.#timer);
    const seq = ++this.#seq;
    if (!q.trim()) {
      this.remote = null;
      this.loading = false;
      return;
    }
    this.loading = true;
    this.#timer = setTimeout(() => this.#load(q, seq), WAIT_MS);
  }

  async #load(q, seq) {
    try {
      const res = await this.fetcher(
        `/api/admin/search?q=${encodeURIComponent(q.trim())}`,
      );
      if (!res.ok) throw new Error(String(res.status));
      const data = await res.json();
      if (seq !== this.#seq) return;
      this.remote = data;
      this.failed = false;
    } catch {
      if (seq !== this.#seq) return;
      // Jamais de résultats d'une recherche d'avant sous la nouvelle saisie
      this.remote = null;
      this.failed = true;
    }
    this.loading = false;
  }

  retry() {
    this.type(this.query);
  }

  move(step) {
    const n = this.items.length;
    if (n) this.active = (this.active + step + n) % n;
  }

  /** Mémorise la fiche choisie et rend son adresse. */
  pick(item = this.items[this.active]) {
    if (!item) return null;
    this.recent = remember(this.recent, item);
    try {
      this.storage?.setItem("zik_admin_recent", JSON.stringify(this.recent));
    } catch {
      // stockage plein ou refusé : la liste reste en mémoire
    }
    return item.href;
  }

  reset() {
    clearTimeout(this.#timer);
    this.#seq++;
    this.query = "";
    this.remote = null;
    this.failed = false;
    this.loading = false;
    this.active = 0;
  }
}
