import { watchConnection } from "../connection.js";
import { envoyer, memeManche } from "../commande.js";
import { io } from "socket.io-client";
import { listenPlayer } from "./playerEvents.js";
import { forgetResume, leaveResume, readResume } from "./resume.js";
import { podium } from "./endView.js";

// État du téléphone d'un joueur du mode Salon et connexion à la partie.
export class SalonPlayer {
  // Formulaire pour rejoindre
  codeInput = $state("");
  usernameInput = $state("");
  joinError = $state("");
  joining = $state(false);
  // Téléphone qui jouait récemment dans ce salon : on propose de reprendre sa place
  resume = $state(null);
  // Pseudo déjà dans la soirée sans le jeton de ce téléphone : « C'est toi ? »
  nameTaken = $state(null);
  reclaimPending = $state(false);
  // Soirée complète : en file, puis entrée annoncée par un bandeau
  waiting = $state(false);
  admitted = $state(false);
  // Jeton du joueur, gardé en mémoire : le stockage peut être bloqué (navigation privée)
  token = null;
  joinCode = ""; // code visé par la dernière tentative de jonction

  // Partie
  joined = $state(false);
  username = $state("");
  code = $state("");
  title = $state(null); // nom de la soirée, dessiné sur la story
  invite = $state(false); // carte « Organiser ma soirée » (jamais en soirée Pro)
  ended = $state(false); // l'hôte a fermé la soirée : écran de fin, l'invitation devant
  answerMode = $state("free");
  phase = $state("lobby");
  round = $state(0);
  total = $state(10);
  myScore = $state(0);
  // Classement vu du téléphone : { top, me, count }, jamais la liste complète
  ranking = $state(null);
  timerVal = $state(0);
  startSec = $state(0);
  nextSec = $state(0);
  nextShown = $state(true);
  timerMax = $state(30);
  choices = $state(null);

  // Ce que le joueur a trouvé dans la manche
  foundArtist = $state(false);
  foundTitle = $state(false);
  foundFeats = $state([]);
  foundExtras = $state([]);
  extras = $state([]); // labels des réponses supplémentaires du round
  allFound = $state(false);

  timerStarted = $state(false); // l'hôte a lancé la musique
  chosenIndex = $state(null); // QCM : case choisie par ce joueur
  revealCorrectIndex = $state(null); // QCM : bonne case (envoyée par round_end)

  guess = $state("");
  roundEnd = $state(null);
  finalRanking = $state(null);
  feedback = $state(null);
  error = $state("");

  roster = $state({ recent: [], count: 0 });
  teams = $state(null);
  night = $state(null);
  buzzer = $state(null);
  videoOutage = $state(null);
  adminNotice = $state("");
  // Le serveur redémarre (déploiement) : reprise automatique à la reconnexion
  restarting = $state(false);
  // Cet écran a perdu le réseau (affiché après quelques secondes)
  connLost = $state(false);
  // Après un redémarrage : « mise à jour terminée », la manche repart seule
  restored = $state(null);
  specialIntro = $state(false);
  buzzLocked = $state(false);
  special = $state(null);
  intermission = $state(null);
  finale = $state(null);
  myTeam = $state(null);
  // « Changer » d'équipe : la liste revient en plein écran
  teamOpen = $state(false);
  paused = $state(false);
  // « Une autre ! » demandé par ce joueur à la fin de la partie
  encore = $state(false);
  // Partie suivante lancée, manche 1 pas encore arrivée
  replaying = $state(false);

  socket = null;
  // Annoncé par le serveur à l'arrivée : renvoi des commandes à partir de 2
  protocole = 0;
  revealTimer = null; // délai avant de passer au résumé
  #feedbackTimer = null;
  errorTimer = null;
  #sb;

  myRank = $derived(this.ranking?.me?.rank ?? 0);
  board = $derived(podium(this.ranking));
  team = $derived(this.teams?.find((t) => t.id === this.myTeam));
  teamName = $derived(this.team?.name);
  // Sans équipe valable (pas choisie, ou retirée par la régie) : on choisit
  choosingTeam = $derived(!!this.teams && (!this.team || this.teamOpen));

  constructor(sb) {
    this.#sb = sb;
  }

  showFeedback(data) {
    this.feedback = data;
    clearTimeout(this.#feedbackTimer);
    this.#feedbackTimer = setTimeout(() => {
      this.feedback = null;
    }, 2200);
  }

  pickTeam = (id) => {
    this.myTeam = id;
    this.teamOpen = false;
    this.socket?.emit("salon_pick_team", { team: id });
  };

  submitGuess = () => {
    if (this.allFound || !this.guess.trim()) return;
    const guess = this.guess.trim();
    const tient = memeManche(this, () => !this.allFound);
    envoyer(
      this.socket,
      "salon_submit_guess",
      { guess },
      { tient, protocole: this.protocole },
    );
    this.guess = "";
  };

  #notReceived = (msg = "Pas reçu, retape") =>
    this.showFeedback({ type: "miss", correct: false, msg });

  // Verrouillé seulement quand le serveur a reçu la réponse : hors ligne le tap
  // n'est pas envoyé, et sans accusé la case est rendue
  submitChoice = (index) => {
    if (this.allFound || this.chosenIndex !== null) return;
    if (!this.socket?.connected) return this.#notReceived();
    const round = this.round;
    this.chosenIndex = index;
    this.socket
      .timeout(3000)
      .emit("salon_submit_choice", { choiceIndex: index }, (err, kept) => {
        // Manche finie ou état renvoyé à la reconnexion : le serveur a parlé
        if (this.round !== round || this.allFound) return;
        if (!err && Number.isInteger(kept)) {
          this.chosenIndex = kept;
          this.allFound = true;
        } else if (this.chosenIndex === index) {
          this.chosenIndex = null;
          this.#notReceived();
        }
      });
  };

  // Hors ligne ou pendant le décompte, rien ne part : le serveur refuserait
  toggleEncore = () => {
    if (this.startSec > 0 || this.replaying) return;
    if (!this.socket?.connected) return this.#notReceived("Pas reçu, réessaie");
    this.encore = !this.encore;
    this.socket.emit("salon_encore", { on: this.encore });
  };

  buzz = () => {
    if (this.buzzer || this.buzzLocked || this.allFound) return;
    navigator.vibrate?.(60);
    this.socket.emit("salon_buzz");
  };

  checkResume = (urlCode) => {
    try {
      const r = readResume(localStorage, urlCode);
      // Ce que le joueur a déjà tapé pendant le chargement de la page reste
      this.codeInput = r.code || this.codeInput;
      this.usernameInput = this.usernameInput || r.username;
      this.resume = r.resume;
    } catch {
      /* stockage indisponible : formulaire classique */
    }
  };

  // Formulaire envoyé avant que la page soit prête : on rejoint au chargement,
  // sauf si ce téléphone a sa place ici sous un autre pseudo (carte de reprise)
  joinPending = (pseudo) => {
    this.joining = false;
    if (!pseudo) return;
    if (this.resume?.code === this.codeInput && this.resume.username !== pseudo)
      return;
    this.resume = null;
    this.usernameInput = pseudo;
    this.connectAndJoin();
  };

  forgetResume = () => {
    try {
      forgetResume(localStorage, this.resume.code);
    } catch {
      /* stockage indisponible */
    }
    this.token = null;
    this.resume = null;
    this.usernameInput = "";
  };

  leave = () => {
    // Sinon l'ancienne connexion ramène le téléphone à l'ancien salon
    this.socket?.disconnect();
    this.stopWatch?.();
    this.socket = null;
    this.resume = null;
    try {
      leaveResume(localStorage);
    } catch {
      /* stockage indisponible */
    }
    this.joined = false;
    this.codeInput = "";
  };

  connectAndJoin = () => {
    this.joinError = "";
    this.joining = true;

    const c = this.codeInput.trim().toUpperCase();
    const u = this.usernameInput.trim();
    if (!c || c.length < 6) {
      this.joinError = "Le code fait 6 caractères : il est affiché sur la TV.";
      this.joining = false;
      return;
    }
    if (!u) {
      this.joinError =
        "Choisis un pseudo pour que les autres te reconnaissent.";
      this.joining = false;
      return;
    }

    this.nameTaken = null;
    this.reclaimPending = false;
    // Jeton d'une autre soirée ou d'un autre pseudo : il ne vaut rien ici
    if (c !== this.code || u !== this.username) this.token = null;
    this.joinCode = c;
    this.socket?.disconnect();
    const socket = io({
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });
    this.socket = socket;
    this.stopWatch?.();
    this.stopWatch = watchConnection(socket, (v) => (this.connLost = v));

    // Jeton de ce téléphone : lui seul peut reprendre sa place après une coupure
    this.sendJoin = async () => {
      let token = this.token;
      try {
        token ??= localStorage.getItem("zik_salon_player_" + c);
      } catch {
        /* stockage indisponible : jeton en mémoire */
      }
      const auth = this.#sb
        ? (await this.#sb.auth.getSession().catch(() => null))?.data.session
            ?.access_token
        : null;
      const join = { code: c, username: u, token, auth, wait: true };
      socket.emit("salon_join_player", join);
    };
    socket.on("connect", this.sendJoin);
    listenPlayer(this, socket, c, u);
  };

  // « C'est moi » : l'hôte confirme sur la régie, puis le téléphone reçoit le jeton
  requestReclaim = () => {
    this.reclaimPending = true;
    this.socket?.emit("salon_reclaim_request", {
      code: this.joinCode,
      username: this.nameTaken,
    });
  };

  changeName = () => {
    this.socket?.disconnect();
    this.stopWatch?.();
    this.nameTaken = null;
    this.reclaimPending = false;
    this.usernameInput = "";
  };

  destroy() {
    this.socket?.disconnect();
    this.stopWatch?.();
    this.stopCountdowns?.();
    clearTimeout(this.#feedbackTimer);
    clearTimeout(this.errorTimer);
    clearTimeout(this.revealTimer);
  }
}
