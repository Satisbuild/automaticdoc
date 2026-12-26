/* =====================================================================
   GREJSRALLY - config.js
   Hvor spillet finder backend-API'et. Her må ALDRIG stå hemmeligheder
   (ingen MongoDB-URI, ingen JWT-nøgle) - kun den offentlige API-adresse.

   - Lokalt (localhost / 127.0.0.1 / file://) bruges LOCAL_API.
   - Ellers bruges PROD_API. Sæt den til den HTTPS-hostede backend,
     fx 'https://grejsrally-api.dit-domæne.dk/api'. Er den tom, kan spillet
     stadig spilles som gæst, men konto og leaderboards er slået fra.
   - Til test kan adressen overstyres i browserkonsollen:
       localStorage.setItem('grejsrally_api', 'http://127.0.0.1:3002/api')
   ===================================================================== */
const LOCAL_API = 'http://127.0.0.1:3002/api';
const PROD_API = '';

function resolveApi() {
  const host = location.hostname;
  const isLocal = location.protocol === 'file:' || host === 'localhost' || host === '127.0.0.1' || host === '';
  let api = isLocal ? LOCAL_API : PROD_API;
  try {
    const o = localStorage.getItem('grejsrally_api');
    if (o !== null) api = o;
  } catch (e) { /* lagring kan være spærret */ }
  return api.trim().replace(/\/+$/, '');
}

export const API_BASE = resolveApi();
