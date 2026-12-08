import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanEvent } from "../../../shared/analytics/events.js";
import { enqueue } from "./buffer.js";

function readVersion() {
  try {
    return JSON.parse(readFileSync(join(process.cwd(), "package.json")))
      .version;
  } catch {
    return null;
  }
}
export const VERSION = readVersion();

/**
 * Point de contact du moteur avec la mesure d'audience : un moment métier
 * (soirée créée, partie finie…), sans visiteur ni page. Ne bloque jamais et ne
 * lève jamais. `host` : compte de l'hôte, jamais écrit en base, sert seulement à
 * écarter les soirées animées par un compte admin (flush).
 */
export function track(name, props, host = null) {
  try {
    const clean = cleanEvent(name, props);
    if (!clean) return false;
    return enqueue({
      name,
      at: new Date().toISOString(),
      version: VERSION,
      props: clean,
      ...(host ? { host } : {}),
    });
  } catch {
    return false;
  }
}
