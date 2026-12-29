// Une discussion, un seul problème : un patient, une maladie ou un traitement.
// Ce fichier relie un message à ceux d'avant. Tourne dans le navigateur (alertes) et sur le serveur.
import { LESION } from './cas.mjs';
import { nu } from './nettoyage.mjs';
import { lireUrgence, present } from './urgences.mjs';

/**
 * Un tour déjà passé, tel que le navigateur le renvoie (le serveur ne garde rien).
 * alerte.f : les fiches proposées avec l'alerte ; alerte.douce : montrée au-dessus d'une réponse, sans la bloquer.
 * @typedef {{ sujet: string, voie: string, montre?: string, patient?: string, alerte?: { n: string, s: string[], f?: string[], douce?: boolean } | null }} Tour
 */

const DECRIT_QUELQU_UN = /^(?:(?:un|une|mon|ma|jeune|j'ai|autre)\s+)*(?:homme|femme|patiente?|fille|garcon|nourrisson|bebe|enfant)\b/;
const AUTRE_PATIENT = /\bautre (?:patiente?|cas|question|sujet|malade)\b|\brien a voir\b|\b(?:patiente?|cas) suivante?\b/;
const QUESTION = /\?\s*$|^(?:et |mais |sinon |du coup |donc |alors )?(?:quel|comment|quand|pourquoi|combien|qui|que |qu'|est-ce|faut|peut|puis|doit|dois|dose|poso|bilan|traitement|surveill|conduite|cat\b|contre-?indic|effets?|duree|delai|evic|suivi|examens?|critere|complic|diagnos)/;

const MOT_QUESTION = /\b(?:traitements?|traiter|doses?|posologie|bilan|examens?|surveillance|duree|delai|eviction|criteres?|complications?|contre-?indications?|diagnostic|marges?|biopsie|risques?|contagi\w*)\b/;
const RECIT = /\bdepuis\b|\bsous\b|\bprend\b|\bpris\b|\brecu\b|\ba eu\b|\bdeja\b|\bpas de\b/;

/** Une question, ou une information de plus sur le patient ? Sert quand le modèle se tait. */
export const estQuestion = (t) => QUESTION.test(t) || (MOT_QUESTION.test(t) && !RECIT.test(t));

/** « traitement de la gale » : la maladie et ce qu'on veut en savoir sont dans le message. */
export const seSuffit = (t) => MOT_QUESTION.test(t);

/** « sous méthotrexate pour psoriasis » : le psoriasis est le terrain, pas la question. Rend ce qui reste du texte. */
export const sansTerrain = (t) => t.replace(/\b(?:sous|traitee?s? (?:par|avec)|prend|prenant|recoit|recevant)\b[^,.;?]{1,60}? (?:pour|dans)\b(?:(?! (?:avec|et|qui|depuis|chez)\b)[^,.;?])*/g, ' ');

export const accroche = (debut, suite) => `${debut.replace(/[\s.?!,]+$/, '')}, ${suite.replace(/^et\s+/i, '').replace(/^\p{Lu}(?=\p{Ll}|\s)/u, (c) => c.toLowerCase())}`;

/** La description du patient, telle qu'elle a été écrite, message après message. */
export const patientDe = (fil) => fil.at(-1)?.patient ?? '';

const DEMANDE = "(?:quel(?:le)?s?|que|quoi|comment|faut-il|dois-je|peut-on|on fait|conduite|cat|traitement|diagnostic|bilan)";
const DEMANDE_FIN = new RegExp(`[\\s,.;:]+(?:et\\s+|donc\\s+)?${DEMANDE}(?![\\p{L}])[^,.;]*$`, 'iu');
const DEMANDE_DEBUT = /^(?:quel(?:le)?s? [^,.;]{0,30}?|que faire|conduite à tenir|cat|traitement|diagnostic) (?:pour|devant|chez|si|en cas de) /iu;

/** « Plaques des coudes chez un bébé, quel traitement ? » : la description, sans ce qui est demandé. */
export function sansDemande(texte) {
  const net = texte.replace(/[\s?!.,]+$/, '');
  const reste = net.replace(DEMANDE_DEBUT, '').replace(DEMANDE_FIN, '');
  return LESION.test(nu(reste)) ? reste.replace(/^./u, (c) => c.toUpperCase()) : net;
}

/** Ce qui a déjà été dit et auquel un nouveau message se rattache : le patient, sinon la dernière question. Vide si c'est un autre patient. */
export function dejaDit(message, fil) {
  if (!fil.length || repartDeZero(message, patientDe(fil))) return '';
  return patientDe(fil) || (fil.at(-1).sujet ?? '').replace(/[\s?!.,]+$/, '');
}

/** Vrai quand les mots suffisent à dire que c'est un autre patient : « autre patient », ou une seconde personne décrite. */
export function repartDeZero(message, patient = '') {
  const t = nu(message);
  return AUTRE_PATIENT.test(t) || (Boolean(patient) && DECRIT_QUELQU_UN.test(t) && LESION.test(t) && !estQuestion(t));
}

/**
 * Alerte d'un nouveau message : seul, puis avec le patient déjà décrit (« purpura des jambes », puis « 39 depuis hier »).
 * Une alerte déjà montrée ne revient pas pour les mêmes signes : on doit pouvoir poser une question ensuite.
 */
export function alerteDuFil(message, fil = [], ecartees = [], lit = (t) => t) {
  const zero = fil.length > 0 && repartDeZero(message, patientDe(fil));
  const deja = zero ? [] : [...ecartees, ...fil.map((t) => t.alerte).filter(Boolean)];
  const patient = zero ? '' : patientDe(fil);
  const seul = lireUrgence(message, deja) ?? lireUrgence(lit(message), deja); // une faute de frappe ne doit pas cacher un signe grave
  if (!patient || seul?.type === 'detresse') return seul;
  const ensemble = accroche(patient, message);
  return lireUrgence(ensemble, deja) ?? lireUrgence(lit(ensemble), deja) ?? seul;
}

/** L'alerte de la discussion qui n'a pas été écartée : elle reste affichée au-dessus des réponses suivantes. */
export function rappelDuFil(fil, ecartees = []) {
  const a = fil.map((t) => t.alerte).filter((x) => x && !x.douce).at(-1);
  return a && !ecartees.some((e) => e.n === a.n) ? a : null;
}

// Ce qui change une dose. Si la question complète l'a perdu en route, on le remet.
const FAITS = [
  /(?<!depuis )(?<!il y a )(?<!pendant )(?<!apres )\b\d{1,2}(?:-\d{1,2})? ?ans?\b|nourrisson|nouveau-ne|\bbebe\b|\benfants?\b|\bado(?:lescente?)?s?\b|\badultes?\b/,
  /encein\w*|grossess\w*|allait\w*/,
  /(?:clairance|dfg|clcr)[^\d]{0,12}\d{1,3}|insuffisan\w* renal\w*|dialys\w*/,
];

/** Le message ne parle que du patient : « et à 8 ans ? », « clairance 45 ». */
export const parleDuPatient = (t) => t.split(' ').length <= 7 && (/\bage\b/.test(t) || FAITS.some((r) => r.test(t)));

/** Âge, grossesse et rein déjà dits dans la discussion, absents de la question. */
export function faitsOublies(question, fil) {
  const q = nu(question);
  return FAITS.flatMap((r) => {
    if (r.test(q)) return [];
    for (const t of [...fil].reverse()) {
      const n = nu(t.sujet);
      const vu = present(n, r);
      if (vu) return [n.length === t.sujet.length ? t.sujet.substr(n.indexOf(vu), vu.length).toLowerCase() : vu];
    }
    return [];
  });
}
