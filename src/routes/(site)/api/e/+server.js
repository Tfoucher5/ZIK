import { MAX_BODY, receive } from "#lib/server/services/analytics/collect.js";

const NO_CONTENT = () => new Response(null, { status: 204 });

// Mesure d'audience anonyme : réponse immédiate, le lot part dans le tampon
export async function POST({ request, getClientAddress }) {
  if (Number(request.headers.get("content-length")) > MAX_BODY)
    return NO_CONTENT();
  const text = await request.text().catch(() => null);
  receive(text, {
    // Posée par le proxy Railway ; X-Forwarded-For se falsifie
    ip: request.headers.get("x-real-ip") || getClientAddress(),
    userAgent: request.headers.get("user-agent"),
  });
  return NO_CONTENT();
}
