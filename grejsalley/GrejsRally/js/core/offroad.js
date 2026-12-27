/* =====================================================================
   GREJSRALLY - core/offroad.js
   Fælles konstanter for terræn og banegrænser (egen fil for at undgå
   cirkulære imports mellem track.js og scenery.js).
   ===================================================================== */
export const OFFROAD = Object.freeze({
  heightBlend: 6, // meter fra vejkanten, hvor terrænet glider over i vejens højde
  outOfBounds: 45, // meter fra vejkanten -> "uden for banen" (respawn)
  branchBounds: 30, // meter fra en smutvejs kant
  gateExtra: 3.5, // portene er så meget bredere end vejen i hver side
});
