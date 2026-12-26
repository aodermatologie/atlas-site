// Urgences : première lecture, par règles. Tourne dans le navigateur (alerte immédiate) et sur le serveur.
// Une seconde lecture est faite par le modèle (modele.mjs). Une seule des deux suffit pour alerter.
// Seuils et signes écrits par Claude pour un adulte : À RELIRE PAR UN MÉDECIN avant l'ouverture. Seuils de l'enfant : à écrire.
import { nu } from './nettoyage.mjs';
import { CAS, LESION } from './cas.mjs';

export const SEUILS = { tas: 90, pam: 64, tasHaute: 180, fcHaute: 120, fcBasse: 40, spo2: 92, fr: 22, tHaute: 40, tFievre: 38, tBasse: 35, lactates: 3, recoloration: 3 };

// Signes de gravité isolés : un seul suffit.
export const GRAVITE = /hypota\b|(?:pouls|pls) (?:filant|faible)|(?:tire|tirage)\b(?: en respir)?|ne repond (?:pas|plus)|ne tient (?:plus|pas) debout|sueurs|\bpaleur\b.{0,20}(?:vertige|malaise|sueur)|crache du sang|hemoptys|saigne (?:a flots?|sans arret|du nez sans)|ne (?:mange|s'alimente|boit) plus|mal en point|etat general (?:tres )?altere|morsure de (?:vipere|serpent)|trouble de (?:la )?deglutition|insuffisance renale aigue|(?:oedeme|gonfl)[a-z]* (?:des|de la|de|du) (?:levres?|langue|gorge)|(?:methotrexate|mtx|biotherapie|anti-?tnf|rituximab|ciclosporine|immunosuppr[a-z]*).{0,30}(?:fievre|febril|frisson)|(?:fievre|febril|frisson).{0,40}(?:methotrexate|mtx|biotherapie|anti-?tnf|rituximab|ciclosporine|immunosuppr)|(?:ta|pa|tension) (?:effondr|imprenable|basse|tres basse)|sature mal|\bo2 a \d|oxygene a \d|sous (?:o2|oxygene)|masque (?:a )?haute concentration|tout(?:e)? bleue?s?\b|cyanos|\bdelir|ne se reveille|(?:peut|arrive) (?:plus|pas a) (?:degluti|avaler|parler|respirer|marcher|bouger)|\bbave\b|perte de (?:conscience|vision|vue)|perd (?:connaissance|conscience|la vue)|(?:ne |n'y )?voit (?:plus|double)|vision (?:trouble|flou)|(?:transaminases|asat|alat) a (?:\d{2,}) ?n\b|(?:transaminases|asat|alat) a \d{3,}|arrachement|(?:chimio|leucemi|greff|lymphome|corticoides).{0,40}(?:fievre|febril|frisson)|(?:fievre|febril|frisson).{0,40}(?:chimio|leucemi|greff)|crise convuls|lactates eleves|recoloration lente|recolo[a-z]* (?:tres )?(?:allong|lent|augment)|instable|noradrenaline|catecholamine|sueurs froides|en sueurs?\b|teint (?:gris|cireux)|desorient|hematemese|vomit (?:du |des )?sang|vomissements? de sang|melena|rectorrag|douleurs? thoracique|(?:difficulte|mal|peine) a respirer|n'arrive (?:plus|pas) a (?:respirer|parler|avaler|se lever)|en lambeaux?|fait un malaise|malaise|choc anaphyl|hypotens|hypotent|hypotendu|imprenable|tension tres elevee|(?:chute|effondrement) (?:de )?(?:la )?tension|hyperthermie|hypothermie|bradycardie|tachycardie|desaturation|desature|polypn|tachypn|glasgow bas|marbr|(?:etat de|en) choc|choc (?:sept|hemorr|anaphyl|cardio)|collapsus|sepsis|septicem|syncope|perte de connaissance|\bcoma\b|comateu|inconscient|ne repond (?:plus|pas aux)|confus(?!ion (?:avec|entre|possible|diagnos))|somnolen|lethargi|obnubil|convuls|raideur (?:de (?:la )?)?nuque|anurie|anurique|oligurie|n'urine plus|detresse|respire (?:mal|plus)|gene respir|gene pour respirer|dyspnee (?:aigu|brutal|de repos)|hemorragie(?! (?:sous|en flamm|conjonct|retin|intra|filif))|saigne beaucoup|saignements? (?:massif|abondant|incontrol|important)|arret cardiaque|baisse (?:brutale )?(?:de )?(?:la )?(?:vision|vue)|baisse d'acuite|decollement(?! (?:ungue|de l'ongle|sous|des ongles))|(?:peau|epiderme).{0,14}decoll|nikolsky|hypotoni|geignard|\bgeint|refus(?:e|ant)? (?:de |le )?(?:boire|teter|s'alimenter|biberon)|ne (?:tete|boit) plus/;

const SUICIDE = /idees? (?:suicid|noires)|envie (?:de |d')(?:mourir|en finir)|en finir avec (?:la|ma|sa) vie|tentative de suicide|(?:tente|essaye|essaie) de (?:se suicider|se tuer|mettre fin)|mettre fin a (?:ses|mes) jours|veut (?:mourir|se tuer|en finir)|veux (?:mourir|me tuer|en finir)|(?:me|se) (?:suicider|tuer)\b|suicidaire(?! (?:et|sous) (?:isotr|roacc))/;

// Tous les groupes d'une urgence doivent être présents, hors négation.
// fiche : la fiche idéale, ouverte dès qu'elle existe ; repli : [fiche, titre de section] en attendant.
// selon : plusieurs causes possibles, aucune n'est affirmée ; les fiches sont proposées ensemble.
export const URGENCES_LUPUS = [
  {
    // Pas de fiche : hors dermatologie. Un antécédent ancien ne doit pas alerter.
    nom: 'Embolie pulmonaire', contexte: /\bpatient|\bhomme|\bfemme|\d ans\b|depuis|arret|dyspn|essouffl|suspicion|suspect|douleur|necros|\bavk\b|anticoag/,
    groupes: [
      /(?<!(?:antecedents?|atcd|ancienne|histoire|risque) (?:de |d')?(?:une )?)embolie pulmonaire(?! (?:ancienne|en (?:19|20)\d\d|il y a (?:\d+|un|une|quelques|plusieurs) (?:mois|ans?|annees?)))/,
    ],
  },
  {
    nom: 'Purpura fulminans', fiche: 'purpura-fulminans', repli: ['lesions-necrotiques', 'Urgences à reconnaître d\'emblée'],
    groupes: [
      /purpura|taches? (?:violett|violac|pourpre)|petechi/,
      /fievre|febril|frisson|sepsis|necro|ecchymo|hypoten|marbr|raideur|confus|\bchoc\b|extensif|extension|s'etend|s'etale/,
    ],
  },
  {
    nom: 'Infection nécrosante de la peau', fiche: 'fasciite-necrosante', repli: ['lesions-necrotiques', 'Urgences à reconnaître d\'emblée'],
    groupes: [
      /doul[a-z]* (?:tres |trop )?(?:intens|disproport[a-z]*|atroce|insupport|majeur)|tres douloureu|crepit|hypoesth/,
      /fievre|febril|frisson|sepsis|crepit|livid|cyanos|hemorrag|quelques heures|rapid/,
      /placard|rouge|oedeme|cellulite|dermohypo|erysipel|jambe|membre|bras|cuisse/,
    ],
  },
  {
    nom: 'Infection nécrosante de la peau', fiche: 'fasciite-necrosante', repli: ['lesions-necrotiques', 'Urgences à reconnaître d\'emblée'],
    groupes: [
      /doul[a-z]* (?:tres |trop )?disproport/,
      /placard|rouge|oedeme|cellulite|dermohypo|erysipel|jambe|membre|bras|cuisse|pied|main/,
    ],
  },
  {
    nom: 'Infection grave chez un patient fragile', fiche: 'ecthyma-gangrenosum', repli: ['lesions-necrotiques', 'Urgences à reconnaître d\'emblée'],
    groupes: [
      /neutropen|aplasi|chimio|greffe/,
      /necros|necroti|escarre|noiratre|\bnoire?s?\b/,
    ],
  },
  {
    nom: 'Nécrose ou ischémie d\'un doigt', fiche: 'necroses-digitales', repli: ['lesions-necrotiques', 'Urgences à reconnaître d\'emblée'],
    groupes: [
      /doigt|orteil/,
      /\bbleue?s?\b|\bnoire?s?\b|necros|sans pouls|gangren/,
    ],
  },
  {
    nom: 'Ischémie d\'un membre ou d\'un doigt', fiche: 'necroses-digitales', repli: ['lesions-necrotiques', 'Urgences à reconnaître d\'emblée'],
    groupes: [
      /doigt|orteil|\bpied|\bmain|membre|jambe/,
      /pouls (?:absent|non percu)|sans pouls|pas de pouls|cyanos|(?<!au )(?<!le )\bfroide?s?\b|glace/,
      /necros|noir|bleu|blanc|cyanos|doul|(?:sans |pas de )?pouls|brutal|brusq/,
    ],
  },
  {
    nom: 'Anaphylaxie ou angiœdème avec gêne respiratoire', fiche: 'anaphylaxie', repli: ['urticaire-aigue', 'Critères diagnostiques de l\'anaphylaxie'],
    groupes: [
      /urticar|urticair|(?:gonfl|oedeme)[a-z]*(?: [a-z]+){0,3} (?:visage|levre|paupi|langue|face)|(?:gonflement|oedeme) (?:de |des |du )?(?:la |le |les )?(?:langue|levre|visage|face|paupi|gorge)|(?:visage|levres?|langue|paupieres?) (?:gonfl|oedem)|angioedeme/,
      /perte de con|malaise|\bbave|degluti|avaler|gene respir|gene pour respirer|respire mal|a respirer|a parler|dyspn|essouffl|stridor|voix|gorge|larynx|langue|malaise|hypoten|desatur|vomiss/,
    ],
  },
  {
    nom: 'Purpura thrombopénique ou hémorragique', fiche: 'purpuras',
    groupes: [
      /purpura|petechi|ecchymos/,
      /plaquettes? (?:a |< ?|= ?)?(?:\d{1,2}(?: ?000)?|\d{1,2} ?g)\b|thrombopeni|saigne|epistaxis|gingivorrag|bulles? hemorrag|urine du sang|hematuri|urines? rouge|proteinuri/,
    ],
  },
  {
    nom: 'Peau noire ou violacée douloureuse', fiche: 'lesions-necrotiques', repli: ['lesions-necrotiques', 'Urgences à reconnaître d\'emblée'],
    groupes: [
      /\bnoire?s?\b|necros|violace|livid|bulles? de sang|bulles? hemorrag/,
      /tres douloureu|doul[a-z]* (?:intens|atroce|insupport|majeur)|dialys|diabet|fievre|febril|frisson/,
      /plaque|peau|jambe|cuisse|pied|bras|main|ventre|abdomen|sein|membre/,
    ],
  },
  {
    nom: 'Varicelle pendant la grossesse', fiche: 'varicelle',
    groupes: [
      /varicel/,
      /encein|grossess/,
      /femme|patiente|encein/,
    ],
  },
  {
    nom: 'Peau rouge étendue avec fièvre', fiche: 'erythrodermie', repli: ['erythrodermie', ''],
    groupes: [
      /rouge (?:partout|de la tete aux pieds|sur tout le corps)|tout le corps rouge|erythroderm/,
      /fievre|febril|frisson|hypotherm/,
    ],
  },
  {
    nom: 'Fièvre chez un patient neutropénique',
    groupes: [
      /neutropen|aplasi|agranulocyt|\bpnn\b.{0,8}\b[0-4]\d\d\b/,
      /fievre|febril|frisson/,
    ],
  },
  {
    nom: 'Vésicules chez un nouveau-né', fiche: 'herpes-neonatal',
    groupes: [
      /nouveau-?ne|(?:nourrisson|bebe) (?:de )?(?:\d{1,2} (?:jours|semaines)|(?:1|un) mois)/,
      /vesicul|bulle|pustul/,
    ],
  },
  {
    nom: 'Varicelle ou zona graves', fiche: 'zona', repli: ['zona', 'Formes graves et formes de l\'immunodéprimé'],
    groupes: [
      /varicel|zona/,
      /dissemin|essouffl|dyspn|hemorrag|encephal|desatur|polypn|(?:greff|immunodep|aplasi|chimio).{0,40}(?:fievre|febril|dissemin|etendu|diffus)/,
    ],
  },
  {
    nom: 'Anaphylaxie', fiche: 'anaphylaxie', repli: ['urticaire-aigue', 'Critères diagnostiques de l\'anaphylaxie'],
    groupes: [
      /anaphylax|anaphylact/,
    ],
  },
  {
    nom: 'Toxidermie grave', fiche: 'toxidermies', repli: ['toxidermies', ''],
    groupes: [
      /decoll|nikolsky|bulle|erosion|lambeau|cocarde|arrache/,
      /medicament|antibio|amox|bactrim|cotrimox|allopurinol|lamotrig|carbamaz|\bains\b|muqueu|bouche|buccal|lambeau|\bsous [a-z]{5}/,
      /decoll|nikolsky|muqueu|bouche|buccal|yeux rouge|lambeau|fievre|febril|necro/,
    ],
  },
  {
    nom: 'Choc toxique', fiche: 'chocs-toxiques', repli: ['chocs-toxiques', ''],
    groupes: [
      /eruption|erythem|rougeur|scarlat|erythroderm|exanthem/,
      /hypoten|confus|\bchoc\b|tampon|malaise|marbr/,
      /choc toxi|tampon/,
    ],
  },
  {
    // Plusieurs causes possibles : on nomme ce qu'on voit, et on propose les fiches.
    nom: 'Éruption avec signe de choc', selon: ['anaphylaxie', 'chocs-toxiques', 'purpura-fulminans', 'toxidermies'],
    groupes: [
      /eruption|erythem|rougeur|scarlat|erythroderm|exanthem/,
      /hypoten|confus|\bchoc\b|malaise|marbr/,
    ],
  },
  {
    nom: 'Eczéma herpétique (Kaposi-Juliusberg)', fiche: 'syndrome-de-kaposi-juliusberg', repli: ['dermatite-atopique', 'Complications infectieuses'],
    groupes: [
      /atopi|eczema|\bda\b/,
      /vesicul|ombiliqu|herpe|erosions? (?:groupee|monomorph)/,
    ],
  },
  {
    nom: 'Zona ophtalmique', fiche: 'zona', repli: ['zona', 'Complications oculaires du zona ophtalmique'],
    groupes: [
      /zona|vesicul/,
      /\boeil|\byeux|\bnez\b|\bfront\b|paupi|ophtalm|vision/,
    ],
  },
  {
    nom: 'DRESS (toxidermie avec atteinte d\'organe)', fiche: 'toxidermies', repli: ['toxidermies', ''],
    groupes: [
      /\bdress\b|eruption|exanthem|erythroderm|visage gonfl/,
      /adenopath|ganglion|transaminase|hepatit|cytolyse|eosinophil|insuffisance renale|adenopath/,
      /\bdress\b|eosinophil|transaminase|cytolyse|medicament|carbamaz|allopurinol|lamotrig|bactrim|cotrimox|minocycl|\bsous [a-z]{5}/,
    ],
  },
  {
    nom: 'Fièvre chez un tout-petit (moins de 3 mois)',
    groupes: [
      /nouveau-?ne|(?:nourrisson|bebe|enfant|fille|garcon) (?:de |d')?(?:\d{1,2} (?:jours|semaines)|(?:1|2|un|deux) mois)/,
      /fievre|febril|hypothermie|hyperthermie/,
    ],
  },
  {
    nom: 'Pustulose ou maladie bulleuse avec fièvre',
    groupes: [
      /pustul|pemphig/,
      /fievre|febril|frisson/,
      /partout|generalis|diffus|etendu|pemphig|39|4[01]|mal en point/,
    ],
  },
  {
    nom: 'Morsure ou griffure infectée',
    groupes: [
      /morsure|mordu|griffure|griffe par/,
      /fievre|febril|gonfl|purul|\bpus\b|rouge|chaude/,
    ],
  },
  {
    nom: 'Érythrodermie', fiche: 'erythrodermie', repli: ['erythrodermie', ''],
    groupes: [
      /erythroderm|toute la peau (?:est )?rouge/,
    ],
  },
  {
    nom: 'Brûlure grave possible', fiche: 'brulures', repli: ['brulures', 'Critères de gravité (RPP SFAR, SFB, SFMU et ADARPEF 2020)'],
    groupes: [
      /brul(?:e|ee|es|ees) (?:par|avec|au|a l|sur)|brulures? (?:du visage|de la main|des mains|du perine|circulaire|par|a l|au|sur \d|avec|acide|soude|electri|chimi|etendu|profond|du? [23])|acide sur|ebouill|bouillant|flamme|electrocut/,
    ],
  },
  {
    nom: 'Hypotension : état de choc possible', selon: ['anaphylaxie', 'purpura-fulminans', 'fasciite-necrosante', 'chocs-toxiques'],
    groupes: [
      /hypota\b|hypotens|hypotent|hypotendu|(?:ta|pa|tension) (?:effondr|imprenable|basse|tres basse)|imprenable|(?:chute|effondrement) (?:de )?(?:la )?tension|collapsus|(?:etat de|en) choc/,
    ],
  },
  {
    nom: 'Signe de gravité',
    groupes: [
      GRAVITE,
    ],
  },
];

// La négation s'arrête à la virgule et à « et » : « sans pouls et marbrée » reste une alerte.
const NEGATION = /\b(pas|sans|aucune?|ni|absence)\b(?:(?! et )[^.,;]){0,25}$/;

/** Premier passage du texte qui correspond, sauf s'il est nié juste avant (« pas de fièvre »). */
export function present(texte, regle) {
  for (const m of texte.matchAll(new RegExp(regle.source, 'g'))) if (!NEGATION.test(texte.slice(0, m.index))) return m[0];
  return '';
}

/** Constantes chiffrées anormales, traduites en mots reconnus par GRAVITE. « TA 7/4 » → hypotension. */
export function constantes(t, original = t) {
  const S = SEUILS;
  const trouvees = [];
  const meme = original.length === t.length;
  const lire = (regle, traduire) => {
    for (const m of t.matchAll(regle)) {
      const mot = traduire(m);
      if (mot) trouvees.push({ mot, ecrit: (meme ? original.slice(m.index, m.index + m[0].length) : m[0]).trim() });
    }
  };
  const LIEN = String.raw`[^a-z0-9]{0,3}(?:(?:a|de|mesuree a|basse a|chute a|autour de)[^a-z0-9]{1,2})?`;
  const mmHg = (n, dixieme = 0) => (n < 30 ? n * 10 + dixieme : n);
  const deuxChiffres = (m) => { const x = mmHg(+m[1]); return x <= S.tas && mmHg(+m[2]) < x ? 'hypotension' : ''; };

  lire(new RegExp(String.raw`\b(?:t\.?a\.?|p\.?a\.?|tas|pression(?: arterielle)?|tensions?(?: arterielle)?)(?![a-z])${LIEN}(\d{1,3})(?:[.,](\d))?(?:\s*(?:/|sur)\s*\d{1,3})?(?!\s*(?:ans|mg|jours|mois|%))`, 'g'),
    (m) => { const x = mmHg(+m[1], +m[2] || 0); return x >= 30 && x <= S.tas ? 'hypotension' : x >= S.tasHaute ? 'tension tres elevee' : ''; });
  lire(/\b(\d{1,3})\s*\/\s*(\d{1,3})\s*(?:de |en )?(?:ta|pa|tension)\b/g, deuxChiffres);
  lire(/\b(?:il|elle|patiente?|est) (?:a|est a)?\s*(\d{1,3})\s*\/\s*(\d{1,3})\b(?!\s*(?:mg|par|j))/g, deuxChiffres);
  lire(/^(\d{1,3})\s*\/\s*(\d{1,3})(?! *(?:mg|par|jour|j\b))/g, deuxChiffres);
  if (meme) {
    for (const m of original.matchAll(/\b(PAS|PAM)(?![A-Za-z])[^A-Za-z0-9]{0,3}(?:à )?(\d{2,3})/g)) {
      if (+m[2] <= (m[1] === 'PAM' ? S.pam : S.tas)) trouvees.push({ mot: 'hypotension', ecrit: m[0] });
    }
  }
  lire(new RegExp(String.raw`\b(?:fc|pouls|frequence cardiaque|tachycarde?i?e?|tachy|bradycardie?|brady|coeur|bat)(?![a-z])${LIEN}(\d{2,3})`, 'g'), (m) => (+m[1] >= S.fcHaute ? 'tachycardie' : +m[1] <= S.fcBasse ? 'bradycardie' : ''));
  lire(new RegExp(String.raw`\b(?:satu?|saturation|sature|spo2|sao2|desature|desaturation|desat)(?![a-z])${LIEN}(\d{2,3})`, 'g'), (m) => (+m[1] <= S.spo2 ? 'desaturation' : ''));
  lire(new RegExp(String.raw`\b(?:fr|frequence respiratoire)(?![a-z])${LIEN}(\d{2})`, 'g'), (m) => (+m[1] >= S.fr ? 'polypnee' : ''));
  lire(/\brespire a (\d{2})/g, (m) => (+m[1] >= S.fr ? 'polypnee' : ''));
  const fievre = (x) => (x >= S.tHaute ? 'hyperthermie fievre' : x <= S.tBasse ? 'hypothermie' : x >= S.tFievre ? 'fievre' : '');
  lire(/(?<=^|[,.] ?|\bet |\ba )(3[89]|4[0-2])(?:[.,](\d))? (?:depuis (?:hier|ce matin|cette nuit|\d+ ?(?:h|j))|hier|ce (?:matin|soir)|cette nuit)/g, (m) => fievre(+m[1]));
  lire(/\b(3[89]|4[0-3])(?:[.,](\d))?\s*(?:°c?|de (?:fievre|temperature)|de t\b)/g, (m) => fievre(+m[1]));
  lire(/\b(3[89]|4[0-3])[.,](\d)\b(?!\s*(?:mg|kg|%|cm|mm|ans))/g, (m) => fievre(+m[1]));
  lire(/(?:\bt°?|\btemperature|\btemp|\bfievre|\bfebrile?)[^a-z0-9]{0,3}(?:a )?(3\d|4[0-3])(?:[.,](\d))?(?!\d|\s*(?:ans|mg|jours|mois|sem|%|kg))/g, (m) => fievre(+m[1] + (+m[2] || 0) / 10));
  lire(/\blactates?\b[^a-z0-9]{0,3}(?:a )?(\d{1,2})/g, (m) => (+m[1] >= S.lactates ? 'lactates eleves' : ''));
  lire(/\b(?:trc|temps de recolo[a-z]*)\b[^a-z0-9]{0,3}(?:a |> ?)?(\d)/g, (m) => (+m[1] >= S.recoloration ? 'recoloration lente' : ''));
  lire(new RegExp(String.raw`\b(?:gcs|glasgow)(?![a-z])${LIEN}(\d{1,2})`, 'g'), (m) => (+m[1] < 15 && +m[1] >= 3 ? 'glasgow bas' : ''));
  return trouvees;
}

/** Le mot entier tel que la personne l'a écrit, pour l'affichage. */
function motEcrit(x, t, original, cst) {
  const i = t.indexOf(x);
  if (i < 0) return cst.find((c) => c.mot.includes(x) || x.includes(c.mot))?.ecrit ?? x;
  if (original.length !== t.length) return x;
  let a = i;
  let b = i + x.length;
  while (/\p{L}/u.test(original[a - 1] ?? '')) a--;
  while (/\p{L}/u.test(original[b] ?? '')) b++;
  return original.slice(a, b).toLowerCase();
}

/**
 * @param {string} texte message déjà nettoyé
 * @param {{ n: string, s: string[] }[]} ecartees urgences déjà écartées par le médecin, avec leurs signes
 * @returns {{ type: 'detresse' } | { type: 'urgence', nom: string, signes: string[], fiche?: string, repli?: [string, string], selon?: string[] } | null}
 */
export function lireUrgence(texte, ecartees = []) {
  const t = nu(texte);
  if (present(t, SUICIDE) && !/\b(risque|lien|surveill|effet)/.test(t)) return { type: 'detresse' };
  const cst = constantes(t, texte);
  const avecConstantes = `${t} . ${cst.map((c) => c.mot).join(' ')}`;
  const unCas = CAS.test(t) || LESION.test(t);
  for (const u of URGENCES_LUPUS) {
    // Hors d'un cas, le nom seul d'une maladie est une question de cours, pas une alerte.
    if (!unCas && (/^Zona|Eczéma/.test(u.nom) || (/Érythro|^Anaphylaxie$/.test(u.nom) && t.split(' ').length > 3))) continue;
    if (u.contexte && !u.contexte.test(t)) continue;
    const vus = u.groupes.map((g) => present(avecConstantes, g));
    if (!vus.every(Boolean)) continue;
    const generale = u.groupes[0] === GRAVITE;
    const chiffres = generale || u.groupes.length === 1 ? cst.filter((c) => GRAVITE.test(c.mot)).map((c) => c.ecrit) : [];
    const signes = [...new Set([...vus.map((x) => motEcrit(x, t, texte, cst)), ...chiffres])];
    // Une urgence écartée ne se tait que si TOUS ses signes ont déjà été écartés. L'alerte générale ne répète pas les signes écartés sous un autre nom.
    const connus = ecartees.filter((e) => generale || e.n === u.nom).flatMap((e) => e.s.map(nu));
    if (connus.length && signes.every((s) => connus.includes(nu(s)))) continue;
    return { type: 'urgence', nom: u.nom, signes, fiche: u.fiche, repli: u.repli, selon: u.selon };
  }
  return null;
}
