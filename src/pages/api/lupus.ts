// GET  /api/lupus → { acces: 'ouvert' | 'code' | 'ferme' }
// POST /api/lupus { question, fil?, ecartees?, nouveau?, lie? } → la réponse de Lupus (voir src/lib/lupus/moteur.mjs)
// Avec « Accept: application/x-ndjson », la première phrase part dès qu'elle est prête : {phrase}, puis la réponse complète, une ligne chacune.
// Rien n'est conservé : ni la question, ni la réponse, ni l'adresse (hors compteur en mémoire).
import type { APIRoute } from 'astro';
import { adresseClient } from '../../lib/coffre.mjs';
import { acces, lireMessage, lupus } from '../../lib/lupus/serveur.mjs';

export const prerender = false;

const json = (corps: unknown, statut = 200, entetes: Record<string, string> = {}) =>
  new Response(JSON.stringify(corps), {
    status: statut,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...entetes },
  });

export const GET: APIRoute = ({ request }) => {
  const a = acces(request);
  if (a !== 'ferme') lupus(); // charge les fiches et prévient le service de recherche avant la première question
  return json({ acces: a });
};

export const POST: APIRoute = async ({ request, clientAddress }) => {
  const a = acces(request);
  if (a !== 'ouvert') return json({ erreur: a }, a === 'code' ? 401 : 503);
  if (Number(request.headers.get('content-length') ?? 0) > 60_000) return json({ erreur: 'trop-long' }, 413);

  const { moteur, plafond, limiteur } = lupus();
  const ip = adresseClient(request, clientAddress);
  const etat = limiteur.etat(ip);
  if (etat.bloque) {
    const s = Math.max(1, Math.ceil(etat.reessayerDans / 1000));
    return json({ erreur: 'bloque', reessayerDans: s }, 429, { 'Retry-After': String(s) });
  }
  limiteur.echec(ip);

  const message = lireMessage(await request.json().catch(() => null));
  if (!message) return json({ erreur: 'requete' }, 400);

  const repond = async (dit?: (phrase: string) => void) => {
    const r = await moteur.repond(message, { avecModele: moteur.modele.pret && plafond.prendre(), dit });
    // Seule trace : le nom de liste d'une maladie sans fiche ou d'un médicament sans ligne, jamais la question.
    if ('sansFiche' in r && r.sansFiche) console.log(`[lupus] sans fiche : ${r.sansFiche}`);
    if ('horsTableau' in r && r.horsTableau) console.log(`[lupus] sans ligne de dose : ${r.horsTableau.molecule}`);
    return r;
  };
  const panne = (e: unknown) => { console.error('[lupus] erreur', e instanceof Error ? e.name : ''); return { erreur: 'indisponible' }; };

  if (request.headers.get('accept')?.includes('application/x-ndjson')) {
    const code = new TextEncoder();
    const flux = new ReadableStream({
      async start(c) {
        // La personne a pu fermer la page entre-temps.
        const envoie = (o: unknown) => { try { c.enqueue(code.encode(`${JSON.stringify(o)}\n`)); } catch { /* page fermée */ } };
        envoie(await repond((phrase) => envoie({ phrase })).catch(panne));
        try { c.close(); } catch { /* page fermée */ }
      },
    });
    return new Response(flux, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' } });
  }
  try { return json(await repond()); } catch (e) { return json(panne(e), 500); }
};
