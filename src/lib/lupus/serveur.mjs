// Lupus côté serveur : configuration, instance unique, accès et plafonds.
import { Limiteur, configCoffre, lireCookie, lireSession } from '../coffre.mjs';
import { configModele } from './modele.mjs';
import { Lupus, lireDonnees } from './moteur.mjs';

/**
 * LUPUS_ACTIF : non (par défaut) · coffre (réservé à qui a saisi le code du coffre-fort) · oui (ouvert à tous).
 * En mode « coffre », les doses non relues sont visibles, avec leur étiquette. En mode « oui », jamais.
 */
export function configLupus(env = process.env) {
  const mode = ['coffre', 'oui'].includes(env.LUPUS_ACTIF ?? '') ? env.LUPUS_ACTIF : 'non';
  return {
    mode,
    modele: configModele(env),
    // Une clé OVHcloud suffit ; sinon, le service à héberger soi-même (services/recherche).
    sens: env.LUPUS_SENS_CLE
      ? { cle: env.LUPUS_SENS_CLE.trim(), dossier: env.LUPUS_SENS_DOSSIER || 'vecteurs', ...(env.LUPUS_SENS_URL && { url: env.LUPUS_SENS_URL }), ...(env.LUPUS_SENS_MODELE && { modele: env.LUPUS_SENS_MODELE }) }
      : { adresse: env.LUPUS_RECHERCHE_URL, jeton: env.LUPUS_RECHERCHE_JETON },
    maxJour: Number.parseInt(env.LUPUS_MAX_JOUR ?? '', 10) || 1000,
  };
}

/** Qui peut utiliser Lupus ? ouvert · code (il faut le code du coffre-fort) · ferme */
export function acces(request, env = process.env) {
  const { mode } = configLupus(env);
  if (mode === 'non') return 'ferme';
  if (mode === 'oui') return 'ouvert';
  const c = configCoffre(env);
  return lireSession(lireCookie(request.headers.get('cookie')), c.secret, c.version) ? 'ouvert' : 'code';
}

/** Nombre de questions envoyées au modèle par jour. Au-delà, Lupus continue sans modèle : la dépense est bornée. */
export class Plafond {
  constructor(max) { this.max = max; this.jour = ''; this.n = 0; }

  prendre(maintenant = new Date()) {
    const jour = maintenant.toISOString().slice(0, 10);
    if (jour !== this.jour) { this.jour = jour; this.n = 0; }
    if (this.n >= this.max) return false;
    this.n += 1;
    return true;
  }
}

let instance = null;

/** Chargé à la première demande (environ une demi-seconde), puis gardé. */
export function lupus(env = process.env) {
  if (!instance) {
    const c = configLupus(env);
    instance = {
      moteur: new Lupus(lireDonnees(), { essai: c.mode === 'coffre', modele: c.modele, sens: c.sens }),
      plafond: new Plafond(c.maxJour),
      // Un hôpital entier peut sortir par une seule adresse : la limite par adresse reste large.
      limiteur: new Limiteur({ essais: 120, fenetre: 10 * 60 * 1000, globalMax: Infinity }),
    };
    instance.moteur.sens.declarer().catch((e) => console.error(`[lupus] recherche par le sens injoignable : ${e.message}`));
  }
  return instance;
}

const VOIES = new Set(['detresse', 'urgence', 'dose', 'fiche', 'situation', 'contexte', 'rien']);
const texte = (x, max) => (typeof x === 'string' ? x.trim().slice(0, max) : '');

/** Vérifie et borne ce qui vient du navigateur. null si la demande est inutilisable. */
export function lireMessage(corps) {
  const question = texte(corps?.question, 1500);
  if (!question) return null;
  const sujet = texte(corps?.avant?.sujet, 3000);
  const ecartees = (Array.isArray(corps?.ecartees) ? corps.ecartees : []).slice(0, 10)
    .map((e) => ({ n: texte(e?.n, 80), s: (Array.isArray(e?.s) ? e.s : []).slice(0, 12).map((x) => texte(x, 60)).filter(Boolean) }))
    .filter((e) => e.n);
  return {
    question,
    avant: sujet ? { sujet, voie: VOIES.has(corps.avant.voie) ? corps.avant.voie : 'rien' } : undefined,
    ecartees,
    nouveau: corps?.nouveau === true,
  };
}
