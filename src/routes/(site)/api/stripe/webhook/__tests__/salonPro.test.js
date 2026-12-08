import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";

// Stripe, base et mails simulés : rien ne sort
vi.mock("#lib/server/config.js", () => ({
  supabase: {},
  getAdminClient: () => ({
    schema: () => ({ rpc: async () => ({ data: null, error: null }) }),
  }),
}));
const invoices = vi.hoisted(() => ({ retrieve: vi.fn() }));
vi.mock("#lib/server/stripe.js", () => ({
  getStripe: () => ({
    webhooks: { constructEvent: (body) => JSON.parse(body) },
    subscriptions: { retrieve: async (id) => ({ id }) },
    invoices,
  }),
}));
const pro = vi.hoisted(() => ({
  getProRow: vi.fn(),
  activateNight: vi.fn(),
  syncSubscription: vi.fn(),
  isPro: vi.fn(),
}));
vi.mock("#lib/server/services/pro.js", async (orig) => ({
  ...(await orig()),
  ...pro,
}));
vi.mock("#lib/server/mail/send.js", () => ({
  sendMail: vi.fn(async () => {}),
  ADMIN_EMAIL: "admin@test",
}));
vi.mock("#lib/server/services/admin/alerts.js", () => ({
  alertAdminsSafe: vi.fn(),
}));

const { POST } = await import("../+server.js");
const { salonRooms, setIO, analytics } = await import("#lib/server/state.js");
const { resetAnalytics } =
  await import("#lib/server/services/analytics/buffer.js");
const paiements = () =>
  analytics.queue.filter((e) => e.name === "paiement_ok").map((e) => e.props);
const { sendMail } = await import("#lib/server/mail/send.js");

const ACTIF = { status: "active", current_period_end: "2099-01-01T00:00:00Z" };

const emissions = [];
const io = {
  to: (cible) => ({
    emit: (event, payload) =>
      emissions.push({ cibles: [].concat(cible), event, payload }),
  }),
};

function salon(code, hostUserId) {
  salonRooms[code] = {
    code,
    hostUserId,
    pro: false,
    players: {},
    banned: new Set(),
    settings: {},
    game: {
      fullPlaylist: [],
      sessionPlaylist: [],
      played: [],
      currentTrack: null,
    },
  };
  return salonRooms[code];
}

const session = (extra = {}) => ({
  id: "cs_1",
  client_reference_id: "u1",
  payment_status: "paid",
  mode: "payment",
  customer: "cus_1",
  metadata: { plan: "night" },
  amount_total: 990,
  currency: "eur",
  ...extra,
});

const webhook = (object) =>
  POST({
    request: new Request("http://x/api/stripe/webhook", {
      method: "POST",
      body: JSON.stringify({
        type: "checkout.session.completed",
        data: { object },
      }),
      headers: { "stripe-signature": "simulée" },
    }),
  });

const salonPro = () => emissions.filter((e) => e.event === "salon_pro");

beforeEach(() => {
  emissions.length = 0;
  for (const k of Object.keys(salonRooms)) delete salonRooms[k];
  for (const f of Object.values(pro)) f.mockReset();
  pro.getProRow.mockResolvedValue(ACTIF);
  sendMail.mockClear();
  invoices.retrieve.mockReset();
  setIO(io);
  resetAnalytics();
});
afterEach(() => setIO(null));

describe("webhook Stripe : le salon en cours passe Pro", () => {
  it("passe Soirée payé : le salon de l'acheteur bascule et la régie le voit", async () => {
    const s = salon("SOIR01", "u1");
    const res = await webhook(session());
    expect(res.status).toBe(200);
    expect(pro.activateNight).toHaveBeenCalledOnce();
    expect(s.pro).toBe(true);
    expect(salonPro()).toHaveLength(1);
    expect(salonPro()[0].cibles).toEqual([
      "salon:screens:SOIR01",
      "salon:ctrl:SOIR01",
    ]);
  });

  it("webhook rejoué : rien n'est refait", async () => {
    const s = salon("SOIR01", "u1");
    await webhook(session());
    pro.getProRow.mockResolvedValue({ ...ACTIF, stripe_last_session: "cs_1" });
    await webhook(session());
    expect(pro.activateNight).toHaveBeenCalledOnce();
    expect(salonPro()).toHaveLength(1);
    expect(s.pro).toBe(true);
    // Mesure d'audience : un paiement compté une fois, sans compte ni e-mail
    expect(paiements()).toEqual([{ offre: "night" }]);
  });

  it("rejeu après un premier passage coupé : le salon bascule", async () => {
    const s = salon("SOIR01", "u1");
    pro.getProRow
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error("base injoignable"));
    await expect(webhook(session())).rejects.toThrow();
    expect(s.pro).toBe(false);
    pro.getProRow.mockResolvedValue({ ...ACTIF, stripe_last_session: "cs_1" });
    expect((await webhook(session())).status).toBe(200);
    expect(pro.activateNight).toHaveBeenCalledOnce();
    expect(s.pro).toBe(true);
  });

  it("aucune ligne active en base : le salon ne bascule pas", async () => {
    const s = salon("ABON01", "u1");
    pro.getProRow.mockResolvedValue({
      status: "canceled",
      current_period_end: "2099-01-01T00:00:00Z",
    });
    await webhook(session({ mode: "subscription", subscription: "sub_1" }));
    expect(s.pro).toBe(false);
    expect(emissions).toHaveLength(0);
  });

  it("panne côté salon : 200 et mails partis quand même", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    salon("SOIR01", "u1");
    setIO({
      to: () => {
        throw new Error("socket en panne");
      },
    });
    const res = await webhook(session());
    expect(res.status).toBe(200);
    expect(sendMail).toHaveBeenCalled();
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });

  it("non payé ou sans compte : rien ne bouge", async () => {
    const s = salon("SOIR01", "u1");
    await webhook(session({ payment_status: "unpaid" }));
    await webhook(session({ client_reference_id: null }));
    expect(s.pro).toBe(false);
    expect(pro.activateNight).not.toHaveBeenCalled();
    expect(emissions).toHaveLength(0);
    expect(paiements()).toEqual([]);
  });

  it("le salon d'un autre compte ou d'un invité reste gratuit", async () => {
    const autre = salon("AUTR01", "u2");
    const invite = salon("INVI01", null);
    await webhook(session());
    expect(autre.pro).toBe(false);
    expect(invite.pro).toBe(false);
  });

  it("abonnement : le salon bascule aussi", async () => {
    const s = salon("ABON01", "u1");
    const res = await webhook(
      session({ mode: "subscription", subscription: "sub_1" }),
    );
    expect(res.status).toBe(200);
    expect(pro.syncSubscription).toHaveBeenCalledWith({ id: "sub_1" }, "cs_1");
    expect(s.pro).toBe(true);
  });

  it("acheteur sans salon en cours : 200", async () => {
    const res = await webhook(session());
    expect(res.status).toBe(200);
    expect(pro.activateNight).toHaveBeenCalledOnce();
  });
});

const FACTURE = "https://invoice.stripe.com/i/acct_1/live_x";
const mailClient = () =>
  sendMail.mock.calls.map(([m]) => m).find((m) => m.to !== "admin@test");

describe("webhook Stripe : la facture part avec le mail de bienvenue", () => {
  it("met le lien de la facture dans le mail du client", async () => {
    invoices.retrieve.mockResolvedValue({ hosted_invoice_url: FACTURE });
    await webhook(
      session({ invoice: "in_1", customer_details: { email: "c@bar.fr" } }),
    );
    // Le délai va dans les options de requête : en paramètre, Stripe répond 400
    expect(invoices.retrieve).toHaveBeenCalledWith(
      "in_1",
      {},
      { timeout: 5000 },
    );
    expect(mailClient().html).toContain(FACTURE);
  });

  it("abonnement : lien de la facture aussi", async () => {
    invoices.retrieve.mockResolvedValue({ hosted_invoice_url: FACTURE });
    await webhook(
      session({
        mode: "subscription",
        subscription: "sub_1",
        invoice: "in_2",
        metadata: { plan: "monthly" },
        customer_details: { email: "c@bar.fr" },
      }),
    );
    expect(mailClient().html).toContain(FACTURE);
  });

  it("facture encore sans lien : repli et trace", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    invoices.retrieve.mockResolvedValue({ hosted_invoice_url: null });
    await webhook(
      session({ invoice: "in_1", customer_details: { email: "c@bar.fr" } }),
    );
    expect(mailClient().html).toContain("Mes factures");
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("Stripe injoignable pour la facture : le mail part quand même", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    invoices.retrieve.mockRejectedValue(new Error("Stripe en panne"));
    const res = await webhook(
      session({ invoice: "in_1", customer_details: { email: "c@bar.fr" } }),
    );
    expect(res.status).toBe(200);
    expect(mailClient().html).toContain("Mes factures");
    err.mockRestore();
  });

  it("session sans facture : pas d'appel Stripe", async () => {
    await webhook(session({ customer_details: { email: "c@bar.fr" } }));
    expect(invoices.retrieve).not.toHaveBeenCalled();
    expect(mailClient()).toBeDefined();
  });
});
