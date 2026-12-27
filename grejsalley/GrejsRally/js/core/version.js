/* =====================================================================
   GREJSRALLY - core/version.js
   SIM_VERSION skal hæves, hver gang noget ændres, der kan påvirke et
   løbs resultat: fysikprofilen, banegeometrien eller race-logikken.
   Serveren afviser replays med en anden version, og gamle rekorder
   kan derfor ikke blandes med nye.
   ===================================================================== */
export const SIM_VERSION = 2;
export const GAME_VERSION = '2.0.0';
