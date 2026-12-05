// @ts-check
// Heure et hasard du moteur de la soirée : un test de modèle ou le rejeu
// d'une soirée les remplace pour refaire la même partie ; makeChoices et
// pickStart, hors de salon/, reçoivent random en paramètre. Les identifiants
// (jetons, codes de journal) n'en font pas partie : ils restent tirés par
// crypto.
export const clock = {
  now: () => Date.now(),
  random: () => Math.random(),
};

export const now = () => clock.now();
export const random = () => clock.random();
export const isoNow = () => new Date(clock.now()).toISOString();
