/* =====================================================================
   GREJSRALLY - core/version.js
   SIM_VERSION skal hæves, hver gang noget ændres, der kan påvirke et
   løbs resultat: fysikprofilen, banegeometrien eller race-logikken.
   Serveren afviser replays med en anden version, og gamle rekorder
   kan derfor ikke blandes med nye.
   ===================================================================== */
export const SIM_VERSION = 1;
export const GAME_VERSION = '1.0.0';
