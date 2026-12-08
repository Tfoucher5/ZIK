// @ts-check

// Forme de l'état d'un salon, déclarée en un seul endroit : on déclare un
// champ avant de l'écrire. Gardé par les tests : forme.test.js (écritures
// « salon.x », « game.x » du moteur) et forme.setup.js (tout salon posé dans
// salonRooms pendant n'importe quel test, vérifié à la fin du test). Les champs
// « _ » et ceux de SKIP (snapshot.js) ne partent pas dans l'instantané.

/**
 * @typedef {object} SalonSettings
 * @property {number} maxRounds
 * @property {number} roundDuration
 * @property {boolean} manualNext
 * @property {"multiple" | "free" | "buzzer"} answerMode
 * @property {boolean} specials
 * @property {boolean} buzzSound
 * @property {boolean} finaleSound
 * @property {boolean} countStart
 * @property {boolean} countNext
 * @property {number} showAnswerDuration
 * @property {{ id: number, name: string }[] | null} teams
 * @property {string} title
 * @property {boolean} sharePlaylists
 * @property {string[]} playlistIds
 */

/**
 * @typedef {object} Game
 * @property {"lobby" | "round" | "summary" | "gameover"} phase
 * @property {number} currentRound
 * @property {object[]} sessionPlaylist titres de la partie, tirés au départ
 * @property {object[]} fullPlaylist tous les titres des playlists choisies
 * @property {object | null} currentTrack
 * @property {string[] | null} choices propositions du QCM
 * @property {number | null} correctChoiceIndex
 * @property {object[]} history
 * @property {object[]} historyMedia
 * @property {object[]} played
 * @property {number} timerValue
 * @property {boolean} timerActive
 * @property {number} [timerMax]
 * @property {number} startTime
 * @property {number} [endsAt]
 * @property {boolean} paused
 * @property {number} [pausedAt]
 * @property {number} [remainingMs]
 * @property {string | null} firstFinder
 * @property {number | null} [firstFinderS]
 * @property {{ username: string, at: number } | null} [buzzer]
 * @property {object | null} [special] manche spéciale tirée (specials.js)
 * @property {object | null} [currentVideo]
 * @property {Map<object, object>} [videos] vidéos trouvées pendant la soirée
 * @property {object | null} [prefetchedRound]
 * @property {object | null} [replaced]
 * @property {object | null} [mediaCheck]
 * @property {object | null} [lastRoundEnd]
 * @property {number} [skipStreak]
 * @property {boolean} [held]
 * @property {boolean | null} [videoOutage]
 * @property {number} [gen] numéro de manche, change à chaque titre lancé
 * @property {"manche" | "resume"} [restored]
 * @property {string | null} [dbGameId]
 * @property {*} interval
 * @property {import("./alarms.js").Alarm[]} timers minuteurs armés (alarms.js)
 * @property {Partial<Record<import("./alarms.js").AlarmType, *>>} [_alarms]
 * @property {{ kind: string, endsAt: number, show?: boolean } | null} [_break]
 * @property {object | null} [_resolving]
 * @property {boolean} [_starting]
 */

/**
 * @typedef {object} Player
 * @property {string} username
 * @property {string | null} socketId
 * @property {string} token
 * @property {string} [userId]
 * @property {number} score
 * @property {number} [scoreBeforeRound]
 * @property {number} night score de la soirée (plusieurs parties)
 * @property {number} [streak]
 * @property {{ found: number, first: number }} stats
 * @property {number | null} team
 * @property {boolean} foundArtist
 * @property {boolean} foundTitle
 * @property {boolean[]} foundFeats
 * @property {boolean[]} foundExtras
 * @property {boolean} [encore]
 * @property {boolean} _fullFoundCounted
 * @property {number | null} _choiceIndex
 * @property {number | null} _choiceTimeTaken
 * @property {number} _lastGuessAt
 * @property {boolean} [_buzzLocked]
 * @property {number | null} [_buzzMissAt]
 * @property {boolean} [_disconnected]
 * @property {number | null} [_offlineAt]
 * @property {number | null} [_closeAt]
 * @property {*} [_dcTimer]
 */

/**
 * Joueur parti, gardé pour le classement et son retour (departed.js)
 * @typedef {Partial<Player> & { inGame: boolean, left: true }} Departed
 */

/**
 * @typedef {object} Salon
 * @property {string} code
 * @property {string} adminKey
 * @property {boolean} pro
 * @property {boolean} [proGift]
 * @property {string | null} hostUserId
 * @property {string | null} origin
 * @property {number} createdAt
 * @property {SalonSettings} settings
 * @property {Record<string, Player>} players
 * @property {Set<string>} banned
 * @property {Game} game
 * @property {Record<string, Departed>} [departed] joueurs partis, par jeton
 * @property {object[]} [waiting] file d'attente (queue.js)
 * @property {object} [support] appel à un admin (support.js)
 * @property {{ until: number | null } | null} [intermission]
 * @property {boolean} [finale]
 * @property {number} [nightGames]
 * @property {number} [limitHits]
 * @property {boolean} [qrBig]
 * @property {number} [firstMusicAt]
 * @property {string} [journalId]
 * @property {number} [journalSeq]
 * @property {*} _hostDcTimer
 * @property {*} _cleanupTimer
 * @property {*} [_ctrlLeaveTimer]
 * @property {boolean} [_closed]
 * @property {Record<string, *>} [_coalesce]
 * @property {object[]} [_journal]
 * @property {object[]} [_journalTail]
 * @property {{ start: number, n: number, over: number }} [_journalBudget]
 * @property {boolean} [_journalLive]
 * @property {boolean} [_journalClosed]
 * @property {Record<string, string>} [_reclaims]
 * @property {Promise<void>} [_saves]
 * @property {Promise<void>} [_titresWrite]
 * @property {object[]} [_savedPlaylist]
 * @property {number} [_playlistAt]
 * @property {Promise<void>} [_shareSync]
 * @property {boolean} [_tvSound]
 * @property {number} [_tvVolume]
 */

// Champs déclarés, pour la garde des tests. À tenir avec les typedefs.
const words = (s) => s.trim().split(/\s+/);

export const FIELDS = {
  salon: words(`
    code adminKey pro proGift hostUserId origin createdAt settings players
    banned game departed waiting support intermission finale nightGames
    limitHits qrBig firstMusicAt journalId journalSeq _hostDcTimer
    _cleanupTimer _ctrlLeaveTimer _closed _coalesce _journal _journalTail
    _journalBudget _journalLive _journalClosed _reclaims _saves
    _titresWrite _savedPlaylist _playlistAt _shareSync _tvSound _tvVolume
  `),
  settings: words(`
    maxRounds roundDuration manualNext answerMode specials buzzSound
    finaleSound countStart countNext showAnswerDuration teams title
    sharePlaylists playlistIds
  `),
  game: words(`
    phase currentRound sessionPlaylist fullPlaylist currentTrack choices
    correctChoiceIndex history historyMedia played timerValue timerActive
    timerMax startTime endsAt paused pausedAt remainingMs firstFinder
    firstFinderS buzzer special currentVideo videos prefetchedRound
    replaced mediaCheck lastRoundEnd skipStreak held videoOutage gen
    restored dbGameId interval timers _alarms
    _break _resolving _starting
  `),
  player: words(`
    username socketId token userId score scoreBeforeRound night streak
    stats team foundArtist foundTitle foundFeats foundExtras encore
    _fullFoundCounted _choiceIndex _choiceTimeTaken _lastGuessAt
    _buzzLocked _buzzMissAt _disconnected _offlineAt _closeAt _dcTimer
  `),
};

/**
 * @param {object[]} fullPlaylist
 * @returns {Game}
 */
export function newGame(fullPlaylist) {
  return {
    phase: "lobby",
    currentRound: 0,
    sessionPlaylist: [],
    fullPlaylist,
    currentTrack: null,
    choices: null,
    correctChoiceIndex: null,
    interval: null,
    timers: [],
    timerValue: 0,
    timerActive: false,
    startTime: 0,
    firstFinder: null,
    history: [],
    historyMedia: [],
    played: [],
    paused: false,
  };
}

/**
 * Champs présents qui ne sont pas déclarés, par objet (« game.x »).
 * @param {Salon} salon
 * @returns {string[]}
 */
export function undeclared(salon) {
  const out = [];
  const fields = { ...FIELDS, departed: [...FIELDS.player, "inGame", "left"] };
  const check = (obj, kind, where = kind) => {
    for (const k of Object.keys(obj ?? {}))
      if (!fields[kind].includes(k)) out.push(`${where}.${k}`);
  };
  check(salon, "salon");
  check(salon.settings, "settings");
  check(salon.game, "game");
  for (const [u, p] of Object.entries(salon.players ?? {}))
    check(p, "player", `players.${u}`);
  for (const [t, p] of Object.entries(salon.departed ?? {}))
    check(p, "departed", `departed.${t}`);
  return out;
}
