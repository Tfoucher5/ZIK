// Poste « Choisir le son » : la file du jour, le candidat choisi, l'écoute et
// les choix de la session (annulables). L'extrait part toujours de 0.

const URL_TTL_MS = 5 * 60 * 1000;
const NO_URL_TTL_MS = 30 * 1000;
const LOST = "Connexion perdue.";

async function call(body) {
  const r = await fetch("/api/admin/son", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => {
    throw new Error(LOST);
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(d.error || LOST);
  return d;
}

export class Desk {
  queue = $state([]);
  selected = $state(0);
  playing = $state(false);
  audioErr = $state("");
  busy = $state(false);
  error = $state("");
  done = $state(0);
  session = $state([]);
  total = 0;
  #urls = Object.create(null);
  #audio = null;
  #playing = 0;

  constructor(tracks, { makeAudio = (url) => new Audio(url) } = {}) {
    this.queue = tracks.map((t) => ({ ...t }));
    this.total = tracks.length;
    this.makeAudio = makeAudio;
  }

  current = $derived(this.queue[0] ?? null);
  candidates = $derived(this.current?.candidates ?? []);
  candidate = $derived(this.candidates[this.selected] ?? null);

  async url(deezerId) {
    const hit = this.#urls[deezerId];
    if (hit && hit.until > Date.now()) return hit.url;
    const r = await fetch(`/api/admin/son?id=${encodeURIComponent(deezerId)}`);
    // Réseau ou serveur en panne : rien n'est gardé, le message le dit
    if (!r.ok) throw new Error(LOST);
    const d = await r.json().catch(() => ({}));
    const url = d.url ?? null;
    const ttl = url ? URL_TTL_MS : NO_URL_TTL_MS;
    this.#urls[deezerId] = { url, until: Date.now() + ttl };
    return url;
  }

  /** Liens des premiers candidats demandés d'avance : l'écoute part tout de suite. */
  prefetch() {
    for (const t of this.queue.slice(0, 2)) {
      const c = t.candidates?.[0];
      if (c?.has_preview) this.url(c.deezer_id).catch(() => {});
    }
  }

  stop() {
    this.#playing++;
    this.#audio?.pause();
    this.#audio = null;
    this.playing = false;
  }

  async play() {
    const c = this.candidate;
    this.stop();
    const turn = this.#playing;
    this.audioErr = "";
    if (!c) return;
    let url;
    try {
      url = await this.url(c.deezer_id);
    } catch {
      if (turn === this.#playing) this.audioErr = LOST;
      return;
    }
    // Une autre écoute a été demandée pendant l'attente du lien
    if (turn !== this.#playing) return;
    if (!url) {
      this.audioErr = "Deezer ne donne plus l'extrait de ce candidat.";
      return;
    }
    const audio = this.makeAudio(url);
    this.#audio = audio;
    audio.currentTime = 0;
    const ended = () => {
      if (this.#audio === audio) this.playing = false;
    };
    audio.onended = ended;
    this.playing = true;
    await audio.play()?.catch?.(ended);
  }

  toggle() {
    if (this.playing) this.stop();
    else return this.play();
  }

  select(i) {
    if (i < 0 || i >= this.candidates.length) return;
    this.selected = i;
    return this.play();
  }

  move(step) {
    const n = this.candidates.length;
    if (!n) return;
    this.stop();
    this.audioErr = "";
    this.selected = (this.selected + step + n) % n;
  }

  #reset() {
    this.stop();
    this.selected = 0;
    this.audioErr = "";
    this.error = "";
    this.prefetch();
  }

  /** Passer : le titre va en fin de file, rien n'est enregistré. */
  skip() {
    if (this.busy) return;
    if (this.queue.length > 1) this.queue.push(this.queue.shift());
    this.#reset();
  }

  async #act(body, text) {
    const track = this.current;
    if (!track || this.busy) return;
    this.busy = true;
    this.error = "";
    try {
      const r = await call({ ...body, trackId: track.id });
      this.session.unshift({ track, text: text(r), undo: r.undo });
      this.done++;
      this.queue = this.queue.filter((t) => t !== track);
      this.#reset();
    } catch (e) {
      this.error = `« ${track.title} » n'est pas enregistré : ${e.message}`;
    } finally {
      this.busy = false;
    }
  }

  choose() {
    const c = this.candidate;
    if (!c) return;
    return this.#act({ action: "choose", deezerId: c.deezer_id }, (r) =>
      r.dropVideo
        ? "Extrait Deezer, vidéo signalée retirée"
        : "Extrait Deezer, départ 0:00",
    );
  }

  ignore() {
    return this.#act({ action: "skip" }, () => "Ignoré");
  }

  async undo(entry = this.session[0]) {
    if (!entry || this.busy) return;
    this.busy = true;
    this.error = "";
    try {
      await call({ action: "undo", ...entry.undo });
      this.session = this.session.filter((e) => e !== entry);
      this.done--;
      this.queue.unshift(entry.track);
      this.#reset();
    } catch (e) {
      this.error = e.message;
    } finally {
      this.busy = false;
    }
  }
}
