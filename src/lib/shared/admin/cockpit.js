// @ts-check
// Calculs du Cockpit (3 chiffres de la vision, parcours d'une soirée, heures
// de jeu, créneau calme pour livrer). Fonctions pures : le service lit la
// base, ce module compte.

const DAY = 24 * 3600_000;
const WEEK = 7 * DAY;
export const WEEKS = 12;
export const LOYAL_DAYS = 30;

const parisFmt = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  weekday: "short",
  hour: "2-digit",
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const WD = { lun: 0, mar: 1, mer: 2, jeu: 3, ven: 4, sam: 5, dim: 6 };

/** Jour (0 = lundi), heure et date « AAAA-MM-JJ » à Paris. */
export function parisParts(ms) {
  const p = Object.fromEntries(
    parisFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]),
  );
  return {
    dow: WD[/** @type {keyof typeof WD} */ (p.weekday.replace(".", ""))],
    hour: Number(p.hour),
    day: `${p.year}-${p.month}-${p.day}`,
  };
}

/** Partie de soirée réussie : finie à 2 joueurs ou plus. */
export const isSuccess = (g) => !!g.ended_at && (g.player_count ?? 0) >= 2;

// Une soirée court jusqu'à 6 h du matin : 23 h 30 et 0 h 15 sont la même soirée
const EVENING_SHIFT = 6 * 3600_000;
const eveningOf = (t) => parisParts(t - EVENING_SHIFT).day;

const hostsCache = new WeakMap();

/** Parties de chaque hôte avec compte, soirée calculée une seule fois. */
function hostEvenings(games) {
  if (hostsCache.has(games)) return hostsCache.get(games);
  const hosts = new Map();
  for (const g of games) {
    if (!g.host_id) continue;
    const t = Date.parse(g.started_at);
    if (!hosts.has(g.host_id)) hosts.set(g.host_id, []);
    hosts.get(g.host_id).push({ t, day: eveningOf(t) });
  }
  hostsCache.set(games, hosts);
  return hosts;
}

/**
 * Organisateurs fidèles d'une fenêtre : hôtes (avec compte) qui ont joué une
 * soirée dans la fenêtre et une autre soirée dans les 30 jours avant.
 */
export function loyalHosts(games, from, to) {
  let n = 0;
  for (const list of hostEvenings(games).values()) {
    const loyal = list.some(
      (a) =>
        a.t >= from &&
        a.t < to &&
        list.some(
          (b) => b.day !== a.day && b.t < a.t && b.t >= a.t - LOYAL_DAYS * DAY,
        ),
    );
    if (loyal) n++;
  }
  return n;
}

/** Valeur d'un chiffre sur [from, to) et sur la période d'avant. */
function window(games, days, now, measure) {
  const len = days * DAY;
  return {
    value: measure(games, now - len, now),
    previous: measure(games, now - 2 * len, now - len),
  };
}

const successes = (games, from, to) =>
  games.filter((g) => {
    const t = Date.parse(g.started_at);
    return t >= from && t < to && isSuccess(g);
  }).length;

/** 12 semaines glissantes (la plus ancienne d'abord) d'une mesure. */
function weekly(games, now, measure) {
  return Array.from({ length: WEEKS }, (_, i) => {
    const to = now - (WEEKS - 1 - i) * WEEK;
    return measure(games, to - WEEK, to);
  });
}

/** Soirées réussies et organisateurs fidèles, avec leur courbe. */
export function visionFromGames(games, days, now) {
  return {
    success: {
      ...window(games, days, now, successes),
      series: weekly(games, now, successes),
    },
    loyal: {
      ...window(games, days, now, loyalHosts),
      series: weekly(games, now, loyalHosts),
    },
  };
}

/** Clients payants : abonnements Pro actifs + Pass 24 h achetés sur la période. */
export function payingClients(subs, days, now) {
  const since = now - days * DAY;
  let pro = 0;
  let passes = 0;
  for (const s of subs) {
    if (s.plan === "night") {
      if (Date.parse(s.updated_at ?? s.created_at) >= since) passes++;
    } else if (
      s.status === "active" &&
      Date.parse(s.current_period_end) > now &&
      s.plan !== "manual"
    )
      pro++;
  }
  return { value: pro + passes, pro, passes };
}

export function median(values) {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m] : Math.round((v[m - 1] + v[m]) / 2);
}

/** Parcours d'une soirée, d'après la mesure anonyme (ops.events). */
export function funnelFromEvents(events) {
  const by = (name) => events.filter((e) => e.name === name);
  const finished = by("partie_finie");
  return {
    steps: [
      { key: "creee", label: "Soirée créée", n: by("soiree_creee").length },
      {
        key: "musique",
        label: "1re musique lancée",
        n: by("premiere_musique").length,
      },
      {
        key: "finie",
        label: "Parties finies à 2 ou plus",
        n: finished.filter((e) => (e.props?.joueurs ?? 0) >= 2).length,
      },
      {
        key: "relancee",
        label: "Parties relancées",
        n: by("soiree_relancee").length,
      },
    ],
    firstMusicMs: median(by("premiere_musique").map((e) => e.props?.ms)),
    qrJoinMs: median(by("qr_rejoint").map((e) => e.props?.ms)),
    // Pages introuvables exclues : elles ne disent rien d'une panne
    errorScreens: by("ecran_erreur").filter(
      (e) => e.props?.ecran !== "site" || (e.props?.statut ?? 0) >= 500,
    ).length,
  };
}

/** Parties de soirée par jour de la semaine (lundi d'abord) et par heure, à Paris. */
export function playHeat(games) {
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const g of games) {
    const { dow, hour } = parisParts(Date.parse(g.started_at));
    heat[dow][hour]++;
  }
  return heat;
}

const OPEN_FROM = 9;
const OPEN_TO = 19;
const SLOT = 3;

/**
 * Prochain créneau de 3 h, de jour (9 h-19 h à Paris), où l'on joue le moins
 * d'habitude, dans les 48 h : pour livrer sans risquer une soirée.
 */
export function calmSlot(heat, now) {
  const start = Math.ceil(now / 3600_000) * 3600_000;
  let best = null;
  for (let h = 0; h < 48; h++) {
    const t = start + h * 3600_000;
    const { dow, hour } = parisParts(t);
    if (hour < OPEN_FROM || hour + SLOT > OPEN_TO) continue;
    let load = 0;
    for (let k = 0; k < SLOT; k++) load += heat[dow][hour + k];
    if (!best || load < best.load) best = { at: t, hour, load };
  }
  return best && { at: best.at, from: best.hour, to: best.hour + SLOT };
}

/** Où en est un chiffre face à sa cible : part atteinte (0-1) et ce qui manque. */
export function goalProgress(value, goal) {
  if (!goal) return null;
  const v = Math.max(0, Number(value) || 0);
  return { goal, part: Math.min(1, v / goal), left: Math.max(0, goal - v) };
}
