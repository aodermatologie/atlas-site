// Urgences : première lecture, par règles. Tourne dans le navigateur (alerte immédiate) et sur le serveur.
// Une seconde lecture est faite par le modèle (modele.mjs). Une seule des deux suffit pour alerter.
// Seuils et signes écrits par Claude pour un adulte : À RELIRE PAR UN MÉDECIN avant l'ouverture. Seuils de l'enfant : à écrire.
import { nu } from './nettoyage.mjs';
import { CAS, LESION } from './cas.mjs';
import { blocDe, SIGNES, un } from './signes.mjs';

export const SEUILS = { tas: 90, pam: 64, tasHaute: 180, fcHaute: 120, fcBasse: 40, spo2: 92, fr: 22, tHaute: 40, tFievre: 38, tBasse: 35, lactates: 3, recoloration: 3 };

// Signes de gravité isolés : un seul suffit.
export const GRAVITE = un('hypotension', 'hypothermie', 'choc', 'tachycardie', 'bradycardie', 'conscience', 'urines', 'decollement',
  // Respiration : « dyspnée » seule ne suffit pas.
  /\btirage\b|(?:il|elle|bebe|enfant|nourrisson)(?: qui)? tire\b|^tire\b|\bo2 a \d|oxygene a \d|sous (?:o2|oxygene)|masque (?:a )?haute concentration|sature mal|desaturation|desature|polypn|tachypn|cyanos|tout(?:e)? bleue?s?\b|(?:difficulte|mal|peine) a respirer|(?:gene|gene pour) respir|respire (?:mal|plus)|s'etouffe|suffo[cq]|asphyxi|manque d'air|dyspnee (?:aigu|brutal|de repos)|detresse/,
  // Saignement important.
  /crache du sang|hemoptys|saigne (?:a flots?|sans arret|du nez sans|beaucoup)|hematemese|vomit (?:du |des )?sang|vomissements? de sang|melena|rectorrag|hemorragie(?! (?:sous|en flamm|conjonct|retin|intra|filif))|saignements? (?:massif|abondant|incontrol|important)/,
  // Vision, parole, déglutition.
  /perte de (?:vision|vue)|perd la vue|(?:ne |n'y )?voit (?:plus|double)|vision (?:trouble|flou)|baisse (?:brutale )?(?:de )?(?:la )?(?:vision|vue)|baisse d'acuite|trouble de (?:la )?deglutition|(?:n'arrive|peut|arrive) (?:plus|pas a|pas) (?:a )?(?:degluti|avaler|parler|respirer|marcher|bouger|se lever)|\bbave\b|(?:oedeme|gonfl)[a-z]* (?:des|de la|de|du) (?:levres?|langue|gorge)/,
  // Petit enfant.
  /ne (?:mange|s'alimente|boit|tete) plus|refus(?:e|ant)? (?:de |le )?(?:boire|teter|s'alimenter|biberon)|hypotoni|geignard|\bgeint/,
  // Le reste.
  /sueurs?\b(?! (?:noctur|la nuit|excessi|palm|plant|axill|(?:abondantes? )?(?:au niveau )?(?:des|aux) (?:mains|pieds|aisselles|paumes)|qui gene))|\bpaleur\b.{0,20}(?:vertige|malaise|sueur)|malaise|ne tient (?:plus|pas) debout|mal en point|etat general (?:tres )?altere|morsure de (?:vipere|serpent)|instable|arret cardiaque|douleurs? thoracique|raideur (?:de (?:la )?)?nuque|nuque raide|tension tres elevee|fievre tres elevee|(?:transaminases|asat|alat) a (?:\d{2,} ?n\b|\d{3,})/);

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
      un('purpura'),
      un('fievre', 'choc', 'hypotension', 'conscience', 'meninge', 'necrose', 'extension', /purpura ecchymo|\bchoc\b/),
    ],
  },
  {
    nom: 'Infection nécrosante de la peau', fiche: 'fasciite-necrosante', repli: ['lesions-necrotiques', 'Urgences à reconnaître d\'emblée'],
    groupes: [
      un('douleur', 'crepitation', /hypoesth/),
      un('fievre', 'choc', 'hypotension', 'crepitation', 'extension', /livid|cyanos|hemorrag/),
      /placard|rouge|oedeme|cellulite|dermohypo|erysipel|jambe|mollet|membre|bras|cuisse/,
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
      un('neutropenie', /\bchimio|greffe/),
      un('necrose'),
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
      un('urticaire', 'oedeme'),
      un('respiratoire', 'malaise', 'hypotension', 'choc', 'conscience', /\bbave|degluti|avaler|a parler|voix|gorge|larynx|langue|vomi|vertige|minutes|brutal|soudain|d'un coup/),
    ],
  },
  {
    nom: 'Purpura thrombopénique ou hémorragique', fiche: 'purpuras',
    groupes: [
      un('purpura'),
      un('saignement', /plaquettes? (?:a |< ?|= ?)?(?:\d{1,2}(?: ?000)?|\d{1,2} ?g)\b|thrombopeni|bulles? hemorrag|urine du sang|proteinuri/),
    ],
  },
  {
    nom: 'Peau noire ou violacée douloureuse', fiche: 'lesions-necrotiques', repli: ['lesions-necrotiques', 'Urgences à reconnaître d\'emblée'],
    groupes: [
      un('necrose', /violet|violace|bulles? de sang|bulles? hemorrag/),
      un('douleur', 'fievre', 'diabete', 'anticoagulant', /dialys/),
      /plaque|peau|jambe|cuisse|pied|bras|main|ventre|abdomen|sein|membre/,
    ],
  },
  {
    nom: 'Varicelle pendant la grossesse', fiche: 'varicelle',
    groupes: [
      /varicel/,
      un('grossesse'),
    ],
  },
  {
    nom: 'Varicelle chez un patient immunodéprimé', fiche: 'varicelle',
    groupes: [
      /(?<!vaccin[a-z]* (?:contre la |anti-?)?)varicel(?!.*vaccin)/,
      un('immunodepression'),
    ],
  },
  {
    nom: 'Peau rouge étendue avec fièvre', fiche: 'erythrodermie', repli: ['erythrodermie', ''],
    groupes: [
      /rouge (?:partout|de la tete aux pieds|sur tout le corps)|tou(?:t|te) rouge|tout le corps rouge|erythroderm/,
      un('fievre', 'hypothermie'),
    ],
  },
  {
    nom: 'Fièvre chez un patient neutropénique',
    groupes: [
      un('neutropenie'),
      un('fievre'),
    ],
  },
  {
    nom: 'Vésicules chez un nouveau-né', fiche: 'herpes-neonatal',
    groupes: [
      /nouveau-?ne|(?:nourrisson|bebe) (?:de |d')?(?:\d{1,2} (?:jours|semaines)|(?:1|un) mois)/,
      un('vesicules', 'bulles', 'pustules'),
    ],
  },
  {
    nom: 'Varicelle ou zona graves', fiche: 'zona', repli: ['zona', 'Formes graves et formes de l\'immunodéprimé'],
    groupes: [
      /varicel|zona/,
      un('respiratoire', 'conscience', /dissemin|hemorrag|encephal|(?:greff|immunodep|aplasi|chimio).{0,40}(?:fievre|febril|dissemin|etendu|diffus)|(?:etendu|diffus).{0,40}(?:greff|immunodep|aplasi|chimio)/),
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
      un('decollement', 'bulles', /erosion|cocarde/),
      un('medicament', 'muqueuses', /lambeau/),
      un('decollement', 'muqueuses', 'fievre', /necro/),
    ],
  },
  {
    nom: 'Choc toxique', fiche: 'chocs-toxiques', repli: ['chocs-toxiques', ''],
    groupes: [
      un('eruption'),
      un('hypotension', 'choc', 'conscience', 'malaise', /tampon|\bchoc\b/),
      /choc toxi|tampon/,
    ],
  },
  {
    // Plusieurs causes possibles : on nomme ce qu'on voit, et on propose les fiches.
    nom: 'Éruption avec signe de choc', selon: ['anaphylaxie', 'chocs-toxiques', 'purpura-fulminans', 'toxidermies'],
    groupes: [
      un('eruption'),
      un('hypotension', 'choc', 'conscience', 'malaise', /\bchoc\b/),
    ],
  },
  {
    nom: 'Eczéma herpétique (Kaposi-Juliusberg)', fiche: 'syndrome-de-kaposi-juliusberg', repli: ['dermatite-atopique', 'Complications infectieuses'],
    groupes: [
      /atopi|eczema|\bda\b/,
      /vesicul|ombiliqu|cupul|herpe|erosions? (?:groupee|monomorph)/,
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
      un('eruption', /\bdress\b|visage gonfl/),
      un('organe', 'ganglions', 'foie'),
      un('medicament', /\bdress\b|eosinophil|transaminase|cytolyse/),
    ],
  },
  {
    nom: 'Fièvre chez un tout-petit (moins de 3 mois)',
    groupes: [
      un('toutPetit'),
      un('fievre', 'hypothermie'),
    ],
  },
  {
    nom: 'Pustulose ou maladie bulleuse avec fièvre',
    groupes: [
      un('pustules', /pemphig/),
      un('fievre'),
      /partout|generalis|diffus|etendu|pemphig|39|4[01]|mal en point/,
    ],
  },
  {
    nom: 'Morsure ou griffure infectée',
    groupes: [
      /morsure|mordu|griffure|griffe par/,
      un('fievre', /gonfl|purul|\bpus\b|rouge|chaude/),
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
      /brul(?:e|ee|es|ees) (?:par|avec|au|a l|sur)|brulures? (?:du visage|de la main|des mains|du perine|circulaire|par|a l|au|sur \d|avec|acide|soude|electri|chimi|etendu|profond|du? [23]|de tout|de la moitie)|acide sur|ebouill|bouillant|flamme|electrocut/,
    ],
  },
  {
    nom: 'Fièvre chez un patient immunodéprimé',
    groupes: [
      un('immunodepression'),
      un('fievre'),
    ],
  },
  {
    nom: 'Hypotension : état de choc possible', selon: ['anaphylaxie', 'purpura-fulminans', 'fasciite-necrosante', 'chocs-toxiques'],
    groupes: [
      un('hypotension', /collapsus|(?:etat de|en) choc/),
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

/** « ancien purpura », « antécédent de choc », « ne saigne plus » : juste avant ou juste après, le signe est dit passé ou absent. */
const PASSE_AVANT = /(?:\banciens?|\bancienne|\banciennes|\b(?:antecedents?|atcd)(?: d[e'])?|\bnon|\brien ne|\bjamais (?:de|eu de)|\bdepuis la fin d[eu]s?(?: la)?) ?$/;
const PASSE_APRES = /^[a-z]*(?: ?\? ?non\b| [a-z' -]{0,26}?\b(?:exclue?s?|eliminee?s?|ecartee?s?|corrigee?s?|guerie?s?|ancien(?:ne)?s?|resolue?s?|disparue?s?|cicatrisee?s?|terminee?s?|tombee?s? depuis|en remission|negati(?:f|ve)s?|normale?s?|normaux|passagere?|operee?s? en|(?:en|en ete|hiver) (?:19|20)\d\d|il y a \d+ ans|dans l'enfance|de l'enfance|pendant l'enfance)\b|[^.;,]{0,40}, ?(?:c'est |est )?(?:guerie?s?|terminee?s?|passee?s?|finie?s?|resolue?s?|reglee?s?|normale?s?|normaux|ancien(?:ne)?)(?= ?(?:$|[,.;])))/;
const nie = (texte, m) => {
  const avant = texte.slice(0, m.index);
  const apres = texte.slice(m.index + m[0].length);
  return NEGATION.test(avant) || PASSE_AVANT.test(avant) || PASSE_APRES.test(apres) || (/\b(?:ne|n')\s?$/.test(avant) && /^[a-z]* (?:pas|plus|jamais)\b/.test(apres));
};

/** Premier passage du texte qui correspond, sauf s'il est nié (« pas de fièvre ») ou passé (« purpura guéri »). */
export function present(texte, regle) {
  // Un signe commence avec un mot : le syndrome de Graham-Little-Lassueur n'est pas une sueur (Thomas, 28/12/2026).
  for (const m of texte.matchAll(new RegExp(`(?:(?<![a-z])(?=[a-z])|(?=[^a-z]))(?:${regle.source})`, 'g'))) if (!nie(texte, m)) return m[0];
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

  lire(new RegExp(String.raw`\b(?:t\.?a\.?|p\.?a\.?|tas|(?<!a la |vitro-?|digi[a-z]*-?)pression(?: arterielle)?|tensions?(?: arterielle)?)(?![a-z])${LIEN}(\d{1,3})(?:[.,](\d))?(?:\s*(?:/|sur)\s*\d{1,3})?(?!\s*(?:ans|mg|jours|mois|%))`, 'g'),
    (m) => { const x = mmHg(+m[1], +m[2] || 0); return x >= 30 && x <= S.tas ? 'hypotension' : x >= S.tasHaute ? 'tension tres elevee' : ''; });
  lire(/\b(\d{1,3})\s*\/\s*(\d{1,3})\s*(?:de |en )?(?:ta|pa|tension)\b/g, deuxChiffres);
  lire(/\b(?:a )?(\d{1,3}) (?:de |en )?(?:systolique|syst)\b/g, (m) => (mmHg(+m[1]) >= 30 && mmHg(+m[1]) <= S.tas ? 'hypotension' : ''));
  lire(/\b(?:il|elle|patiente?|est) (?:a|est a)?\s*(\d{1,3})\s*\/\s*(\d{1,3})\b(?!\s*(?:mg|par|j))/g, deuxChiffres);
  lire(/^(\d{1,3})\s*\/\s*(\d{1,3})(?! *(?:mg|par|jour|j\b))/g, deuxChiffres);
  if (meme) {
    for (const m of original.matchAll(/\b(PAS|PAM)(?![A-Za-z])[^A-Za-z0-9]{0,3}(?:à )?(\d{2,3})/g)) {
      if (+m[2] <= (m[1] === 'PAM' ? S.pam : S.tas)) trouvees.push({ mot: 'hypotension', ecrit: m[0] });
    }
  }
  lire(new RegExp(String.raw`\b(?:fc|pouls|pls|frequence cardiaque|tachycarde?i?e?|tachy|bradycardie?|brady|coeur|bat|rythme|frequence|fa rapide)(?![a-z])(?: (?:cardiaque|tres|rapide|lente?|autour|sous [a-z]+|au monitoring|symptomatique))*${LIEN}(\d{2,3})(?! ?(?:ans|mg|kg|jours|h\b|%|semaines))`, 'g'), (m) => (+m[1] >= S.fcHaute ? 'tachycardie' : +m[1] <= S.fcBasse ? 'bradycardie' : ''));
  lire(new RegExp(String.raw`\b(?:satu?|saturation|sature|spo2|sao2|desature|desaturation|desat)(?![a-z])${LIEN}(\d{2,3})`, 'g'), (m) => (+m[1] <= S.spo2 ? 'desaturation' : ''));
  lire(new RegExp(String.raw`\b(?:fr|frequence respiratoire)(?![a-z])${LIEN}(\d{2})`, 'g'), (m) => (+m[1] >= S.fr ? 'polypnee' : ''));
  lire(/\brespire a (\d{2})/g, (m) => (+m[1] >= S.fr ? 'polypnee' : ''));
  const fievre = (x) => (x >= S.tHaute ? 'fievre tres elevee' : x <= S.tBasse ? 'hypothermie' : x >= S.tFievre ? 'fievre' : '');
  lire(/(?<=^|[,.] ?|\bet |\ba )(3[89]|4[0-2])(?:[.,](\d))? (?:depuis (?:hier|ce matin|cette nuit|\d+ ?(?:h|j))|hier|ce (?:matin|soir)|cette nuit)/g, (m) => fievre(+m[1]));
  lire(/\b(3[89]|4[0-3])(?:[.,](\d))?\s*(?:°c?|de (?:fievre|temperature)|de t\b)/g, (m) => fievre(+m[1]));
  lire(/\b(3[89]|4[0-3])[.,](\d)\b(?!\s*(?:mg|kg|%|cm|mm|ans))/g, (m) => fievre(+m[1]));
  lire(/(?:\bt°?|\btemperature|\btemp|\bfievre|\bfebrile?)[^a-z0-9]{0,3}(?:a )?(3\d|4[0-3])(?:[.,](\d))?(?!\d|\s*(?:ans|mg|jours|mois|sem|%|kg))/g, (m) => fievre(+m[1] + (+m[2] || 0) / 10));
  lire(/\b(3[89]|4[0-2])(?:[.,]\d)? (?:au thermo|de temp|en (?:rectal|axillaire|tympanique)|sous le bras)/g, (m) => fievre(+m[1]));
  if (!/\b(?:bain|lavage|laver|linge|eau|machine|conserv|frigo|piscine)/.test(t)) {
    lire(/\b(?:t|t°|temp[a-z]*)(?: (?:corporelle|centrale|rectale|axillaire|tympanique|basse|a))+ ?(2\d|3[0-5])(?!\d)/g, (m) => fievre(+m[1]));
    lire(/\b(2[6-9]|3[0-5])(?:[.,]\d)? ?(?:°|de temp(?:erature)?\b)/g, (m) => fievre(+m[1]));
  }
  // Neutrophiles : « PNN 200 », « neutro à 0,4 ». En G/L sous 10, sinon par mm³.
  lire(/\b(?:pnn|neutro[a-z]*|polynucleaires)(?: neutrophiles)?[ :a=<]{1,5}(\d{1,5})(?:[.,](\d+))?(?! ?%|\d)/g, (m) => { const x = +`${m[1]}.${m[2] ?? 0}`; return x < 1 || (x >= 10 && x < 1000) ? 'neutrophiles bas' : ''; });
  // « purpura, 39 » : un nombre seul entre deux virgules est une température, sauf s'il suit une personne (un âge) ou dans une question de dose ou de score.
  if (!/\bmg\b|\bdos[ea]|poso|combien|\b(?:pasi|dlqi|scorad|easi|bsa)\b|encein|grossess/.test(t)) {
    for (const m of t.matchAll(/(?:^|[,;+.] ?|\bet )(3[89]|4[01])(?= ?(?:$|[,;+]|\.(?!\d)|et\b))/g)) {
      if (!/(?:homme|femme|patiente?|fille|garcon|\bh|\bf),? ?$/.test(t.slice(0, m.index))) trouvees.push({ mot: 'fievre', ecrit: m[1] });
    }
  }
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

const DITS = Object.keys(SIGNES).filter((n) => SIGNES[n].dire);

/** « 39 » → « fièvre (39) » : le nom du signe, puis les mots de la personne, sauf s'ils le disent déjà. */
function dit(mot, ecrit) {
  const nom = SIGNES[blocDe(mot, DITS)]?.nom;
  return nom && !nu(ecrit).includes(nu(nom).split(' ')[0]) ? `${nom} (${ecrit.trim()})` : ecrit;
}

/** Les signes présents dans un texte, chiffres compris, hors négation : [{ id, nom, ecrit, chiffre }]. */
export function signesLus(texte) {
  const t = nu(texte);
  const cst = constantes(t, texte);
  return Object.entries(SIGNES).flatMap(([id, { nom, mots, constante = [] }]) => {
    const c = cst.find((x) => constante.some((k) => x.mot.includes(k)));
    const m = present(t, mots);
    return m || c ? [{ id, nom, ecrit: m ? motEcrit(m, t, texte, cst) : c.ecrit, chiffre: !m }] : [];
  });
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
  const avecConstantes = `${t} . ¶ ${cst.map((c) => c.mot).join(' ')}`;
  const unCas = CAS.test(t) || LESION.test(t);
  for (const u of URGENCES_LUPUS) {
    // Hors d'un cas, le nom seul d'une maladie est une question de cours, pas une alerte.
    if (!unCas && (/^Zona|Eczéma/.test(u.nom) || (/Érythro|^Anaphylaxie$/.test(u.nom) && t.split(' ').length > 3))) continue;
    if (u.contexte && !u.contexte.test(t)) continue;
    const vus = u.groupes.map((g) => present(avecConstantes, g));
    if (!vus.every(Boolean)) continue;
    const generale = u.groupes[0] === GRAVITE;
    const chiffres = generale || u.groupes.length === 1 ? cst.filter((c) => GRAVITE.test(`¶ ${c.mot}`)).map((c) => dit(c.mot, c.ecrit)) : [];
    const signes = [...new Set([...vus.map((x) => dit(x, motEcrit(x, t, texte, cst))), ...chiffres])];
    // Une urgence écartée ne se tait que si TOUS ses signes ont déjà été écartés. L'alerte générale ne répète pas les signes écartés sous un autre nom.
    const connus = ecartees.filter((e) => generale || e.n === u.nom).flatMap((e) => e.s.map(nu));
    if (connus.length && signes.every((s) => connus.includes(nu(s)))) continue;
    return { type: 'urgence', nom: u.nom, signes, fiche: u.fiche, repli: u.repli, selon: u.selon };
  }
  return null;
}
