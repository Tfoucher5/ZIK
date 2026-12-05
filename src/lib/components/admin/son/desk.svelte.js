// Poste « Choisir le son » : la file du jour, le candidat choisi, l'écoute et
// les choix de la session (annulables). L'extrait part toujours de 0.

const URL_TTL_MS = 5 * 60 * 1000;

async function call(body) {
  const r = await fetch("/api/admin/son", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) throw new Error(d.error || "Connexion perdue.");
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
    if (hit && hit.at > Date.now() - URL_TTL_MS) return hit.url;
    const r = await fetch(`/api/admin/son?id=${encodeURIComponent(deezerId)}`);
    const d = await r.json().catch(() => ({}));
    const url = r.ok ? (d.url ?? null) : null;
    if (url) this.#urls[deezerId] = { url, at: Date.now() };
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
    this.#audio?.pause();
    this.#audio = null;
    this.playing = false;
  }

  async play() {
    const c = this.candidate;
    this.stop();
    this.audioErr = "";
    if (!c) return;
    const url = await this.url(c.deezer_id).catch(() => null);
    if (c !== this.candidate) return;
    if (!url) {
      this.audioErr = "Deezer ne donne plus l'extrait de ce candidat.";
      return;
    }
    const audio = this.makeAudio(url);
    this.#audio = audio;
    audio.currentTime = 0;
    audio.onended = () => (this.playing = false);
    this.playing = true;
    await audio.play()?.catch?.(() => (this.playing = false));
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
    if (n) this.selected = (this.selected + step + n) % n;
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
      this.queue.shift();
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
      this.error = `Annulation impossible : ${e.message}`;
    } finally {
      this.busy = false;
    }
  }
}
