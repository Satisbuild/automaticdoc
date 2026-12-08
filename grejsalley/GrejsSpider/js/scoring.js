// GrejsSpider – pointregler samlet ét sted.
// Ret værdierne her for at ændre pointsystemet; spilmotoren læser kun herfra.

export const SCORING = Object.freeze({
  start: 500, // startscore
  move: -1, // hvert gyldigt træk mellem kolonner
  deal: -1, // hver uddeling fra bunken
  completedSet: 100, // hver færdig sekvens K–A
  undo: 0, // fortryd gendanner den tidligere score og koster ikke ekstra
});

/** Den score, der vises – aldrig negativ, medmindre spilleren har valgt det. */
export function displayScore(score, allowNegative = false) {
  return allowNegative ? score : Math.max(0, score);
}
