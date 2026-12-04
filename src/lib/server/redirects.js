// Pages retirées : une 301 transmet leur référencement à la page qui les remplace.
const PERMANENT = {
  "/blind-test/soiree": "/soiree",
  "/portfolio": "/",
};

export function permanentRedirect(pathname) {
  return PERMANENT[pathname.replace(/\/+$/, "")] ?? null;
}
