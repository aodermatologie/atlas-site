// Nettoyage d'un message avant tout envoi. Tourne deux fois : dans le navigateur, puis sur le serveur.
// Il retire ce qui peut identifier un patient. Il ne repère pas tout : l'interface le dit, et EDS-Pseudo le complète.

/** Minuscules, sans accents. Garde la longueur du texte, sauf pour « œ » : voir `meme` dans urgences.mjs. */
export const nu = (s) => String(s).toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/’/g, "'");

const NOMS_PROPRES_MEDICAUX = /^(Behçet|Verneuil|Merkel|Bowen|Raynaud|Kaposi|Gorlin|Crohn|Wells|Wood|Nikolsky|Chlamydia|Candida|Staph|Strepto|Lyell|Cowden|Bier|Gibert)/;
const METIER = /\b(ma[çc]on|infirmi[eè]re?|enseignante?|professeure?|instituteur|institutrice|agriculteur|agricultrice|coiffeu(?:r|se)|boulang[eè]re?|chauffeur|avocate?|m[ée]decin|policier|polici[eè]re|militaire|comptable|ing[ée]nieure?|serveu(?:r|se)|cuisini[eè]re?|m[ée]canicien(?:ne)?|jardini[eè]re?|peintre|ouvri[eè]re?|secr[ée]taire|vendeu(?:r|se)|notaire|maire)\b/giu;

const NOM = String.raw`\p{Lu}[\p{L}'-]+(?:\s+\p{Lu}[\p{L}'-]+)?`;
const APRES_CIVILITE = String.raw`(?!ag[ée]|encein|diab|sous|avec|suivi|trait|qui|pour|de\b|d')\p{Ll}[\p{L}'-]{2,}`;

// [ce qu'on cherche, ce qu'on met à la place, ce qu'on annonce]
const RETRAITS = [
  [/[\w.+-]+@[\w-]+\.\w+/g, '', 'une adresse mail'],
  [/\b[12][ .]?\d{2}[ .]?(?:0[1-9]|1[0-2])[ .]?\d{2}[ .]?\d{3}[ .]?\d{3}(?:[ .]?\d{2})?\b/g, '', 'un numéro de sécurité sociale'],
  [/\b0[1-9](?:[ .-]?\d{2}){4}\b/g, '', 'un téléphone'],
  [/\b(?:ipp|nip|ndip|nda|nir)\b\s*:?\s*n?°?\s*\d+/gi, '', 'un numéro de dossier'],
  [/,?\s*(?:\(?\s*)n[ée]+e?s?\s+le\s+\d{1,2}(?:er)?[\s/.-]+(?:\d{1,2}|\p{L}+)[\s/.-]+\d{2,4}\s*\)?/giu, '', 'une date de naissance'],
  [/,?\s*(?:(?:vue?|venue?|hospitalis[ée]+e?|re[çc]ue?|consulte|examin[ée]+e?)\s+)?(?:le|du|au)\s+\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?\b/giu, '', 'une date'],
  [/\b\d{1,2}[/.-]\d{1,2}[/.-](?:19|20)?\d{2}\b/g, '', 'une date'],
  [new RegExp(String.raw`(?:\s+(?:(?:adress[ée]+e?|envoy[ée]+e?|suivie?|vue?)\s+)?(?:par|de|du)(?:\s+l[ae])?)?\s+(?:Dr|Pr|Docteur|Professeur)\.?\s+${NOM}`, 'gu'), '', 'un nom'],
  [new RegExp(String.raw`(^|\s)(?:Mme|Mlle|Madame|Mademoiselle|mme|mlle|madame)\s+${NOM}`, 'gu'), '$1Patiente', 'un nom'],
  [new RegExp(String.raw`(^|\s)(?:M\.|Mr\.?|Monsieur|mr|monsieur)\s+${NOM}`, 'gu'), '$1Patient', 'un nom'],
  [new RegExp(String.raw`\b(?:mme|mlle|madame)\s+${APRES_CIVILITE}`, 'giu'), 'Patiente', 'un nom'],
  [new RegExp(String.raw`\b(?:mr|monsieur)\s+${APRES_CIVILITE}`, 'giu'), 'Patient', 'un nom'],
  [/\b\p{Lu}\p{Ll}+\s+\p{Lu}{3,}\b/gu, 'Patient', 'un nom'],
  [/(?:\bl')?\b(?:CHU|CH|[hH][ôo]pital|[cC]linique)(?:\s+(?:de|du|des|la|le|les|Saint|Sainte|d'|\p{Lu}[\p{L}'-]+))*\s+\p{Lu}[\p{L}'-]+/gu, "l'hôpital", 'un hôpital'],
];

/** Tranche d'âge d'un adulte : elle aide au diagnostic sans donner l'âge exact. La soixantaine est coupée à 65 ans, seuil de plusieurs précautions. */
function tranche(age) {
  if (age >= 90) return '90 ans ou plus';
  if (age < 20) return '18-19 ans';
  if (age >= 60 && age < 70) return age < 65 ? '60-64 ans' : '65-69 ans';
  const dizaine = Math.floor(age / 10) * 10;
  return `${dizaine}-${dizaine + 9} ans`;
}

/** Une date ou une année de naissance devient un âge : exact chez l'enfant (il compte pour la dose), sinon une tranche. */
function naissances(texte, ote, jour = new Date()) {
  return texte.replace(/\b(?:n[ée]+e?s?|naissance|ddn)\s*(?:le|en|:)?\s*(?:(\d{1,2})[/.-](\d{1,2})[/.-])?((?:19|20)\d{2}|\d{2})\b(?![/.-]\d|\s*(?:ans|kg|mg|cm|sa\b))/giu, (tout, j, m, a) => {
    if (a.length === 2 && !m) return tout; // « né en 52 » : trop ambigu
    let annee = Number(a);
    if (a.length === 2) annee += annee > jour.getFullYear() % 100 ? 1900 : 2000;
    const mois = (jour.getFullYear() - annee) * 12 + (m ? jour.getMonth() + 1 - Number(m) - (jour.getDate() < Number(j) ? 1 : 0) : 0);
    if (mois < 0 || mois > 1440) return tout;
    ote.add('une date de naissance');
    if (m && mois < 24) return `${mois} mois`;
    const age = Math.floor(mois / 12);
    return age < 18 ? `${age} ans` : tranche(age);
  });
}

function trancheDage(texte, ote) {
  const lire = (n, tout, avant = '') => {
    const age = Number(n);
    if (age < 18 || age > 115) return tout; // un enfant : l'âge compte pour la dose
    ote.add("l'âge exact");
    return avant + tranche(age);
  };
  return texte
    .replace(/(depuis|il y a|pendant|plus de)?(\s*)(?<!\d-)\b(\d{1,3})\s?(?:ans|yo|y\/o)\b(?! ou plus)/gi, (tout, duree, espace, n) => (duree ? tout : lire(n, tout, espace)))
    // « femme 45a », « patient (72) », « H58 », « F 45, » : seulement collé à la personne, pour ne pas toucher une dose ni un score.
    .replace(/(\b(?:homme|femme|patiente?|monsieur|madame)\s*,?\s*)\(?(\d{2,3})\s?a?\)?(?=\s*(?:[,.;:]|$)|\s+[\p{L}])(?!\s*(?:mg|kg|g|cm|mm|ui|sa|j|jours?|mois|sem|semaines?|lesions?|lésions?|plaques?|a(?:ns)?)\b)/giu, (tout, qui, n) => lire(n, tout, qui))
    .replace(/((?:^|[\s,])[HF]\s?\/?\s?)(\d{2})(?:\s?a)?(?=\s*(?:[,.;:]|$)|\s+\p{Ll})(?!\s*(?:mg|kg|h|j|sa|SA)\b)/gu, (tout, qui, n) => lire(n, tout, qui.replace(/([HF])\s?\/?\s?$/, '$1 ')));
}

/** Repasser sur un texte déjà nettoyé ne change rien : le serveur refait le travail du navigateur.
 * @returns {{ t: string, ote: string[], doute: [string, string][] }} texte nettoyé, ce qui a été retiré, mots à vérifier */
export function nettoie(brut) {
  const ote = new Set();
  let t = naissances(` ${String(brut ?? '')} `, ote);
  for (const [cherche, remplace, nom] of RETRAITS) {
    const apres = t.replace(cherche, remplace);
    if (apres !== t) ote.add(nom);
    t = apres;
  }
  t = trancheDage(t, ote);

  const doute = new Map();
  for (const m of t.matchAll(/(?<=(?:^|\s)(?:à|habite|de|en|au)\s)\p{Lu}\p{Ll}[\p{L}-]+/gu)) {
    if (!NOMS_PROPRES_MEDICAUX.test(m[0])) doute.set(m[0], 'lieu');
  }
  for (const m of t.matchAll(METIER)) doute.set(m[0], 'métier');

  t = t.replace(/\s+([,.])/g, '$1').replace(/([,.])\s*(?=[,.])/g, '').replace(/^[\s,.]+/, '').replace(/\s+/g, ' ').trim();
  return { t: t.replace(/^./u, (c) => c.toUpperCase()), ote: [...ote], doute: [...doute] };
}

/** Texte envoyé hors du site : les lieux et métiers, seulement signalés à l'écran, deviennent « [lieu] » et « [métier] ». */
export function sansDoute({ t, doute }) {
  return doute.reduce((r, [mot, type]) => r.replace(new RegExp(`(?<!\\p{L})${mot.replace(/[^\p{L}]/gu, '.')}(?!\\p{L})`, 'giu'), `[${type}]`), t);
}

const REMPLACEMENTS = { HOPITAL: "l'hôpital", VILLE: '', NOM: '', PRENOM: '' };

/** Applique les repérages d'EDS-Pseudo (service de recherche) au texte déjà nettoyé par les règles. */
export function appliquePseudo(t, entites) {
  let r = t;
  const ote = new Set();
  for (const e of [...entites].sort((a, b) => b.debut - a.debut)) {
    if (!(e.debut >= 0 && e.fin > e.debut && e.fin <= t.length)) continue;
    if (/^(DATE)$/.test(e.type) && !/\d/.test(t.slice(e.debut, e.fin))) continue; // « hier », « ce matin » servent au raisonnement
    r = r.slice(0, e.debut) + (REMPLACEMENTS[e.type] ?? '') + r.slice(e.fin);
    ote.add('un repérage d’EDS-Pseudo');
  }
  return { t: r.replace(/\s+([,.])/g, '$1').replace(/\s+/g, ' ').trim(), ote: [...ote] };
}
