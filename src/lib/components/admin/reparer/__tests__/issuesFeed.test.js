import { describe, it, expect } from "vitest";
import { IssuesFeed } from "../issuesFeed.svelte.js";

const reply = (body, ok = true) => ({ ok, json: async () => body });
const deferred = () => {
  let resolve;
  const p = new Promise((r) => (resolve = r));
  return { p, resolve };
};

describe("IssuesFeed", () => {
  it("charge la liste et les vrais totaux", async () => {
    const feed = new IssuesFeed(async () =>
      reply({ issues: [{ id: 1 }], counts: { all: 421 } }),
    );
    await feed.load("open", "tok");
    expect(feed.issues).toEqual([{ id: 1 }]);
    expect(feed.totals).toEqual({ all: 421 });
    expect(feed.err).toBe("");
  });

  it("une réponse d'une vue quittée est ignorée", async () => {
    const slow = deferred();
    const urls = [];
    const feed = new IssuesFeed((url) => {
      urls.push(url);
      return url.includes("done")
        ? slow.p
        : Promise.resolve(reply({ issues: [{ id: "ouvert" }], counts: null }));
    });
    const first = feed.load("done", "tok");
    await feed.load("open", "tok");
    slow.resolve(reply({ issues: [{ id: "réglé" }], counts: { all: 40 } }));
    await first;
    expect(urls).toHaveLength(2);
    expect(feed.issues).toEqual([{ id: "ouvert" }]);
    expect(feed.totals).toBeNull();
  });

  it("panne réseau ou refus : message, pas de liste vide", async () => {
    const feed = new IssuesFeed(async () => {
      throw new Error("offline");
    });
    await feed.load("open", "tok");
    expect(feed.err).toBe("Chargement impossible.");
    expect(feed.issues).toBeNull();
    const refus = new IssuesFeed(async () => reply({ error: "Non." }, false));
    await refus.load("open", "tok");
    expect(refus.err).toBe("Non.");
    expect(refus.issues).toBeNull();
  });

  it("nouvel essai : repart du chargement, sans faux vide", async () => {
    const wait = deferred();
    let n = 0;
    const feed = new IssuesFeed(() =>
      n++ ? wait.p : Promise.reject(new Error("offline")),
    );
    await feed.load("open", "tok");
    expect(feed.err).not.toBe("");
    const again = feed.load("open", "tok");
    expect(feed.err).toBe("");
    expect(feed.issues).toBeNull();
    wait.resolve(reply({ issues: [], counts: { all: 0 } }));
    await again;
    expect(feed.issues).toEqual([]);
  });

  it("changement de vue : l'ancienne liste disparaît pendant le chargement", async () => {
    const wait = deferred();
    let n = 0;
    const feed = new IssuesFeed(() =>
      n++
        ? wait.p
        : Promise.resolve(reply({ issues: [{ id: 1 }], counts: { all: 1 } })),
    );
    await feed.load("done", "tok");
    const next = feed.load("open", "tok");
    expect(feed.issues).toBeNull();
    expect(feed.totals).toBeNull();
    wait.resolve(reply({ issues: [], counts: { all: 0 } }));
    await next;
  });

  it("sans jeton, rien ne part", async () => {
    let calls = 0;
    const feed = new IssuesFeed(async () => (calls++, reply({})));
    await feed.load("open", "");
    expect(calls).toBe(0);
  });
});
