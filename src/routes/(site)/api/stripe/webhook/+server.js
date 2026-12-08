import { json } from "@sveltejs/kit";
import { getStripe } from "#lib/server/stripe.js";
import {
  getProRow,
  isProActive,
  activateNight,
  syncSubscription,
} from "#lib/server/services/pro.js";
import { sendMail, ADMIN_EMAIL } from "#lib/server/mail/send.js";
import { proWelcome, proSaleAlert } from "#lib/server/mail/proPurchase.js";
import { alertAdminsSafe } from "#lib/server/services/admin/alerts.js";
import { PLAN_LABELS } from "#lib/shared/admin/players.js";
import { noteEvent } from "#lib/server/services/health/opsEvents.js";
import { proForHost } from "#lib/server/socket/salon/pro.js";
import { track } from "#lib/server/services/analytics/track.js";

// Salons en cours de l'acheteur, seulement si l'accès est vraiment ouvert en
// base ; une panne côté salon ne fait jamais échouer le webhook
function salonsPro(userId, row) {
  try {
    if (isProActive(row)) proForHost(userId);
  } catch (e) {
    console.error("[stripe] passage Pro du salon :", e?.message ?? e);
  }
}

// Lien de la facture pour le mail de bienvenue ; sans lui le mail part quand même
async function invoiceUrl(session) {
  if (!session.invoice) return null;
  try {
    const inv = await getStripe().invoices.retrieve(
      session.invoice,
      {},
      { timeout: 5000 },
    );
    if (!inv.hosted_invoice_url)
      console.warn("[stripe] facture sans lien :", session.invoice);
    return inv.hosted_invoice_url ?? null;
  } catch (e) {
    console.error("[stripe] lien de facture :", e?.message ?? e);
    return null;
  }
}

async function onCheckoutCompleted(session) {
  const userId = session.client_reference_id;
  if (!userId || session.payment_status !== "paid") return;
  const before = await getProRow(userId);
  // Déjà traité : on rattrape seulement un passage Pro du salon resté en route
  if (before?.stripe_last_session === session.id)
    return salonsPro(userId, before);

  const plan = session.metadata?.plan;
  if (session.mode === "payment") {
    await activateNight(userId, session.customer, session.id);
  } else {
    const sub = await getStripe().subscriptions.retrieve(session.subscription);
    await syncSubscription(sub, session.id);
  }

  track("paiement_ok", { offre: plan });
  const row = await getProRow(userId);
  salonsPro(userId, row);
  const email = session.customer_details?.email;
  alertAdminsSafe("admin_money", {
    title: `Nouveau Pro : ${PLAN_LABELS[plan] ?? plan ?? "?"}`,
    body: `${email ?? "Un joueur"} · ${((session.amount_total ?? 0) / 100).toLocaleString("fr-FR", { style: "currency", currency: (session.currency ?? "eur").toUpperCase() })}`,
    url: `/admin/users/${userId}`,
    tag: `pro:${session.id}`,
  });
  await Promise.allSettled([
    email &&
      sendMail({
        to: email,
        ...proWelcome({
          plan,
          periodEnd: row.current_period_end,
          invoiceUrl: await invoiceUrl(session),
        }),
      }),
    sendMail({ to: ADMIN_EMAIL, ...proSaleAlert({ email, plan }) }),
  ]);
}

function alertOnSubscriptionChange(event) {
  const sub = event.data.object;
  const before = event.data.previous_attributes ?? {};
  const userId = sub.metadata?.user_id;
  const url = userId ? `/admin/users/${userId}` : "/admin/argent";
  if (event.type === "customer.subscription.deleted")
    alertAdminsSafe("admin_money", {
      title: "Abonnement Pro terminé",
      body: "Un abonné Pro est parti.",
      url,
      tag: `sub:${sub.id}:end`,
    });
  else if (sub.cancel_at_period_end && before.cancel_at_period_end === false)
    alertAdminsSafe("admin_money", {
      title: "Résiliation Pro programmée",
      body: "Un abonné a demandé à ne pas renouveler.",
      url,
      tag: `sub:${sub.id}:cancel`,
    });
  else if (
    sub.status === "past_due" &&
    before.status &&
    before.status !== "past_due"
  )
    alertAdminsSafe("admin_money", {
      title: "Paiement Pro refusé",
      body: "Le renouvellement d'un abonné a échoué.",
      url,
      tag: `sub:${sub.id}:past_due`,
    });
}

// Stripe prévient ZIK des paiements, renouvellements et résiliations
export async function POST({ request }) {
  let event;
  try {
    event = getStripe().webhooks.constructEvent(
      await request.text(),
      request.headers.get("stripe-signature"),
      process.env.STRIPE_WEBHOOK_SECRET,
    );
  } catch (err) {
    console.warn("[stripe] signature refusée :", err.message);
    noteEvent("stripe_bad_signature");
    return json({ error: "Signature invalide" }, { status: 400 });
  }

  switch (event.type) {
    case "checkout.session.completed":
      await onCheckoutCompleted(event.data.object);
      break;
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
      await syncSubscription(event.data.object);
      alertOnSubscriptionChange(event);
      break;
  }
  return json({ received: true });
}
