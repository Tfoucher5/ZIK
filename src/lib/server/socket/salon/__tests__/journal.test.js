import { describe, it, expect, beforeEach, vi } from "vitest";

const closeCallsOf = vi.fn();
vi.mock("../../../services/journal/calls.js", () => ({ closeCallsOf }));

const { salonJournal } = await import("../../../state.js");
const { resetJournal } = await import("../../../services/journal/buffer.js");
const { record, note, closeJournal, recordRoundEnd, recordGameOver } =
  await import("../journal.js");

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

  it("sans salon, rien n'est écrit", () => {
    record(undefined, "erreur");
    expect(salonJournal.queue).toHaveLength(0);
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
      type: "reponse",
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
