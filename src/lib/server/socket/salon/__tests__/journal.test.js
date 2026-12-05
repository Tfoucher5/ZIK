import { describe, it, expect, beforeEach, vi } from "vitest";

const closeCallsOf = vi.fn();
vi.mock("../../../services/journal/calls.js", () => ({ closeCallsOf }));

const { salonJournal } = await import("../../../state.js");
const { resetJournal } = await import("../../../services/journal/buffer.js");
const {
  record,
  note,
  closeJournal,
  recordRoundEnd,
  recordGameOver,
  BUDGET_PER_MIN,
  SEQ_JUMP,
  TAIL,
} = await import("../journal.js");

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const salon = () => ({
  code: "ABC234",
  game: { currentRound: 3, history: [1, 2], firstFinder: "Lou" },
});

beforeEach(() => {
  resetJournal();
  closeCallsOf.mockClear();
});

describe("journal d'un salon", () => {
  it("numérote chaque événement d'un salon, sous un identifiant tiré une fois", () => {
    const s = salon();
    record(s, "manche", { manche: 1 });
    record(s, "pause");
    expect(s.journalId).toMatch(UUID);
    expect(
      salonJournal.queue.map((r) => [r.salon_id, r.salon_code, r.seq, r.type]),
    ).toEqual([
      [s.journalId, "ABC234", 1, "manche"],
      [s.journalId, "ABC234", 2, "pause"],
    ]);
    expect(salonJournal.queue[0].data).toEqual({ manche: 1 });
    expect(Date.parse(salonJournal.queue[0].at)).not.toBeNaN();
  });

  it("deux salons ont chacun leur identifiant et leur numérotation", () => {
    const a = salon();
    const b = salon();
    record(a, "pause");
    record(b, "pause");
    expect(a.journalId).not.toBe(b.journalId);
    expect(salonJournal.queue.map((r) => r.seq)).toEqual([1, 1]);
  });

  it("un client qui boucle ne remplit pas la base, les autres salons restent journalisés", () => {
    vi.useFakeTimers();
    const fou = salon();
    const autre = { ...salon(), code: "XYZ789" };
    for (let i = 0; i < 10_000; i++)
      record(fou, "ecran_arrive", { role: "player", pseudo: `p${i % 2}` });
    record(autre, "manche", { manche: 1 });
    expect(
      salonJournal.queue.filter((r) => r.salon_code === "ABC234"),
    ).toHaveLength(BUDGET_PER_MIN);
    expect(salonJournal.queue.at(-1).salon_code).toBe("XYZ789");
    vi.advanceTimersByTime(60_000);
    record(fou, "pause");
    const fin = salonJournal.queue
      .filter((r) => r.salon_code === "ABC234")
      .slice(-2);
    expect(fin.map((r) => [r.type, r.data])).toEqual([
      ["journal_sature", { jetes: 10_000 - BUDGET_PER_MIN }],
      ["pause", {}],
    ]);
    vi.useRealTimers();
  });

  it("repris après un crash, il saute des numéros au lieu d'en réutiliser", () => {
    const revu = salon();
    revu.journalId = "11111111-2222-4333-8444-555555555555";
    revu.journalSeq = 43;
    record(revu, "ecran_arrive", { role: "screen" });
    record(revu, "pause");
    expect(salonJournal.queue.map((r) => r.seq)).toEqual([
      44 + SEQ_JUMP,
      45 + SEQ_JUMP,
    ]);
  });

  it("une donnée impossible à copier ne fait jamais lever record", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const s = salon();
    Object.defineProperty(s, "journalSeq", {
      get: () => {
        throw new Error("x");
      },
    });
    expect(() => record(s, "pause")).not.toThrow();
  });

  it("sans salon, rien n'est écrit", () => {
    record(undefined, "erreur");
    expect(salonJournal.queue).toHaveLength(0);
  });

  it("garde les derniers événements en mémoire pour /admin/coeur, du plus récent", () => {
    const s = salon();
    for (let i = 0; i < TAIL + 5; i++) record(s, "manche", { manche: i });
    expect(s._journalTail).toHaveLength(TAIL);
    expect(s._journalTail[0]).toMatchObject({ seq: TAIL + 5, type: "manche" });
  });

  it("un texte trop long est coupé à 600 caractères", () => {
    record(salon(), "aide_message", { from: "host" }, "x".repeat(2000));
    expect(salonJournal.queue[0].text).toHaveLength(600);
  });

  it("une note va en base et dans les 30 dernières lignes de l'admin", () => {
    const s = salon();
    for (let i = 0; i < 35; i++) note(s, `ligne ${i}`);
    expect(s._journal).toHaveLength(30);
    expect(s._journal[0].text).toBe("ligne 34");
    expect(salonJournal.queue).toHaveLength(35);
    expect(salonJournal.queue[0]).toMatchObject({
      type: "note",
      text: "ligne 0",
    });
  });

  it("fin de manche : nombre de joueurs qui ont trouvé et le premier, sans la réponse", () => {
    recordRoundEnd(salon(), "timer", [
      { username: "Lou", delta: 3 },
      { username: "Sam", delta: 0 },
      { username: "Inès", delta: 1 },
    ]);
    expect(salonJournal.queue[0]).toMatchObject({
      type: "fin_manche",
      data: { manche: 3, raison: "timer", trouves: 2, premier: "Lou" },
    });
  });

  it("fin de partie : le podium seulement, même à 200 joueurs", () => {
    const scores = Array.from({ length: 200 }, (_, i) => ({
      username: `J${i}`,
      score: 200 - i,
    }));
    recordGameOver(salon(), scores);
    expect(salonJournal.queue[0].data).toEqual({
      manches: 2,
      podium: [
        ["J0", 200],
        ["J1", 199],
        ["J2", 198],
      ],
    });
  });

  it("fermeture : notée une fois, les dossiers d'appel arrêtent leur fenêtre", () => {
    const s = salon();
    s.support = { callId: "c1" };
    closeJournal(s);
    closeJournal(s);
    expect(
      salonJournal.queue.filter((r) => r.type === "salon_ferme"),
    ).toHaveLength(1);
    expect(closeCallsOf).toHaveBeenCalledExactlyOnceWith(s.journalId);
  });

  it("fermeture d'un salon sans appel : aucune écriture dans salon.calls", () => {
    closeJournal(salon());
    expect(closeCallsOf).not.toHaveBeenCalled();
  });
});
