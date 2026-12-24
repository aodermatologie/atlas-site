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

function trancheDage(texte, ote) {
  return texte.replace(/(depuis|il y a|pendant|plus de)?(\s*)(?<!\d-)\b(\d{1,3})\s?ans\b(?! ou plus)/gi, (tout, avant, espace, n) => {
    const age = Number(n);
    if (avant || age < 18) return tout; // une durée, ou un enfant : l'âge compte pour la dose
    ote.add("l'âge exact");
    if (age >= 90) return `${espace}90 ans ou plus`;
    const dizaine = Math.floor(age / 10) * 10;
    return espace + (age < 20 ? '18-19 ans' : `${dizaine}-${dizaine + 9} ans`);
  });
}

/** Repasser sur un texte déjà nettoyé ne change rien : le serveur refait le travail du navigateur.
 * @returns {{ t: string, ote: string[], doute: [string, string][] }} texte nettoyé, ce qui a été retiré, mots à vérifier */
export function nettoie(brut) {
  const ote = new Set();
  let t = ` ${String(brut ?? '')} `;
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
