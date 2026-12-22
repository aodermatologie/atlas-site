// Un cas clinique : le reconnaître, trouver sa fiche de situation, préparer un texte pour un grand modèle.
// Tourne dans le navigateur et sur le serveur.

export const LESION = /nodul|papul|plaque|macul|tache|bulle|vesicul|pustul|purpur|ulcer|erosi|necro|squam|crout|alopec|cheveu|urticar|urticair|rouge|prurit|gratte|demange|bouton|tumeur|kyste|abces|erythem|rougeur|indur|scleros|eruption|lesion/;

export const CAS = /\bpatient|\bhomme|\bfemme|\bfille|\bgarcon|nourrisson|\benfant de|\bbebe|\d ans\b|\bil a\b|\belle a\b|\bdepuis\b|presente|j'evoque|je pense a quoi|hypothes|qu'est[- ]ce que c'est|c'est quoi comme|diagnostic \?$/;

// Ce qu'un cas clinique devrait contenir. [libellé, ce qui prouve que c'est déjà écrit]
const BASE = [
  ['la lésion', LESION],
  ['le siège', /alopec|cheveu|visage|joue|nez|front|oreille|paupi|levre|bouche|langue|cuir chevelu|\bcou\b|nuque|tronc|thorax|dos|ventre|abdom|aissel|aine|\bplis?\b|bras|coude|main|paume|doigt|ongle|genita|verge|gland|vulv|scrot|perian|\banal|fess|cuiss|jambe|genou|cheville|pied|plante|orteil|generalis|partout|diffus|membre|lombes|sein/],
  ['la durée', /depuis|il y a \d|\bj ?\d+|\bhier\b|ce matin|chroniq|par poussees|apparu/],
  ['l\'âge', /\d ans|nourrisson|nouveau-ne|bebe|enfant|\bado|sujet age/],
  ['le terrain', /antecedent|\batcd|diabet|immun|greff|\bvih\b|encein|gross|allait|cancer|leucem|lymphome|dialys|insuffisan|atop|bonne sante|corticoide|methotrexate|tnf|biotherap/],
  ['les signes généraux', /fievre|febril|apyre|\baeg\b|etat general|fatigue|asthen|amaigri|arthralg|articul|adenopath|ganglion|toux|dyspn/],
  ['les médicaments récents', /medicament|traitement|\bsous [a-z]{4}|\bprend\b|antibio|amoxi|\bains\b/],
];

// Trois questions au plus, selon la lésion. [lésion, [[question, déjà répondu]]]
const QUESTIONS = [
  [/nodul|tumeur|kyste/, [
    ['Alignés le long d\'un trajet lymphatique ?', /lymphangit|sporotrich|trajet/],
    ['Ulcération ou croûte ?', /ulcer|crout/],
    ['Séjour en Méditerranée ou sous les tropiques ?', /voyage|mediterran|tropi|afrique|asie|sejour/],
    ['Plaie, piqûre ou morsure avant ?', /plaie|piqu|mors|griff/],
  ]],
  [/bulle/, [
    ['Muqueuse atteinte ?', /muqueu|bouche|genita/],
    ['Bulles tendues ?', /tendue|flasque/],
    ['La peau se décolle au frottement ?', /nikolsky|decoll/],
  ]],
  [/vesicul/, [
    ['Territoire d\'un seul nerf ?', /metamer|dermatome|bande|hemi/],
    ['Récidives au même endroit ?', /recidiv/],
  ]],
  [/purpur/, [
    ['Purpura palpable ?', /palpable|infiltr/],
    ['Douleurs abdominales ou sang dans les urines ?', /abdom|hematur/],
    ['Infection récente ?', /infection|angine/],
  ]],
  [/ulcer|necro/, [
    ['Pouls des pieds présents ?', /pouls/],
    ['Bord violacé ou décollé ?', /violac|decoll/],
    ['Très douloureux ?', /doul/],
  ]],
  [/alopec|cheveu/, [
    ['Orifices des poils encore visibles ?', /orifice|cicatriciel/],
    ['Cheveux cassés ?', /casse/],
    ['Squames ou pustules ?', /squam|pustul/],
  ]],
  [/pustul/, [
    ['Centrées sur un poil ?', /follicul|poil/],
    ['Antécédent de psoriasis ?', /psoria|\bpso\b/],
  ]],
  [/urticar|urticair/, [
    ['Chaque lésion part en moins de 24 heures ?', /24 ?h|fugac/],
    ['Lèvres ou paupières gonflées ?', /levre|paupi|gonfl|angio/],
  ]],
  [/plaque|squam|eczema/, [
    ['Bord actif, centre plus clair ?', /bord|annulair|centre/],
    ['Cuir chevelu ou ongles atteints ?', /cuir chevelu|ongle/],
    ['Corticoïde déjà appliqué ?', /dermocort|cortico|betameth|clobet/],
  ]],
  [/prurit|gratte|demange/, [
    ['Plus fort la nuit ?', /nuit|nocturn|insomn/],
    ['L\'entourage se gratte aussi ?', /entourage|famille|conjoint/],
  ]],
  [/tache|macul|naev|grain de beaute/, [
    ['Changement récent ?', /chang|modifi|evolu/],
    ['Différente des autres taches ?', /differen|vilain/],
    ['Perte de sensibilité ?', /sensib/],
  ]],
];

// Situations cliniques déjà couvertes par une fiche.
export const SITUATIONS = [
  { nom: 'Lésion nécrotique, livedo, purpura rétiforme', mots: /necros|necroti|escarre|livedo|retiforme/, fiche: 'lesions-necrotiques', section: 'Arbre décisionnel' },
  { nom: 'Ulcère de jambe', mots: /ulcer[a-z]*(?: [a-z]+){0,3} (?:jambe|cheville|malleol)|plaie(?: [a-z]+){0,3} (?:jambe|cheville)/, fiche: 'ulceres-jambe', section: 'Principes' },
  { nom: 'Prurit pendant la grossesse', mots: /(?:encein|grossess)[^.]*(?:prurit|gratte|demange)|(?:prurit|gratte|demange)[^.]*(?:encein|grossess)/, fiche: 'cholestase-gravidique', section: 'Place parmi les dermatoses de la grossesse' },
  { nom: 'Purpura des jambes', mots: /purpura/, fiche: 'vascularites-cutanees', section: 'Lésions élémentaires' },
  { nom: 'Phénomène de Raynaud', mots: /doigts? (?:qui )?(?:blanc|blanch|palis)|raynaud/, fiche: 'acrosyndromes-vasculaires', section: 'Démarche devant un phénomène de Raynaud' },
  { nom: 'Taches café-au-lait', mots: /cafe[- ]au[- ]lait/, fiche: 'taches-cafe-au-lait', section: 'Démarche en consultation' },
  { nom: 'Écoulement vaginal', mots: /leucorrhe|pertes vagin|ecoulement vagin/, fiche: 'vaginose-bacterienne', section: 'Démarche du dermatologue-vénérologue devant des leucorrhées' },
  { nom: 'Lésion du gland', mots: /\bgland\b|balanit/, fiche: 'balanites', section: 'Démarche selon la durée' },
  { nom: 'Lésion de la bouche', mots: /langue|palais|gencive|muqueuse buccale|(?:joue|bouche).{0,15}intern/, fiche: 'variations-cavite-buccale', section: 'Orientation selon l\'aspect' },
  { nom: 'Malformation ou tumeur vasculaire', mots: /angiome|hemangiome|malformation vasc/, fiche: 'anomalies-vasculaires', section: 'Démarche diagnostique' },
];

export const situationsPossibles = (t, present) => SITUATIONS.filter((s) => present(t, s.mots));

/** Ce qui manque au cas, et les questions utiles selon la lésion. `diag` : la personne cherche un diagnostic. */
export function lacunes(t, { cas, diag }) {
  const manque = BASE.filter(([, deja]) => !deja.test(t)).map(([nom]) => nom);
  const questions = [...new Set(QUESTIONS.filter(([r]) => r.test(t)).flatMap(([, l]) => l).filter(([, deja]) => !deja.test(t)).map(([q]) => q))];
  return {
    manque: diag ? manque : cas ? manque.filter((x) => /âge|terrain|médic/.test(x)) : [],
    questions: diag ? questions : [],
  };
}

/**
 * Le texte à copier dans Claude, ChatGPT ou Gemini.
 * @param {{ texte: string, diag: boolean, manque: string[], questions: string[], extraits: string[], reponses?: Record<string, string> }} c
 */
export function composeContexte({ texte, diag, manque, questions, extraits, reponses = {} }) {
  const dites = questions.filter((q) => reponses[q] && reponses[q] !== 'passé');
  const inconnues = [...manque, ...questions.filter((q) => !dites.includes(q)).map((q) => q.replace(/\s\?$/, ''))];
  const bloc = (titre, lignes) => (lignes.length ? `\n${titre}\n${lignes.map((l) => `- ${l}`).join('\n')}\n` : '');
  return [
    "Question d'un interne en dermatologie. Aucune donnée identifiante.\n",
    `\n${texte}\n`,
    bloc('Précisions :', dites.map((q) => `${q} ${reponses[q]}`)),
    bloc('Non renseigné (ne suppose rien) :', inconnues.map((x) => x[0].toUpperCase() + x.slice(1))),
    bloc("Extraits d'Atlas, en cours de relecture :", extraits),
    extraits.length ? 'Appuie-toi sur ces extraits et signale tout désaccord avec les recommandations.\n' : '',
    diag
      ? '\nCommence par les questions ou les signes manquants qui changeraient le plus ta réponse. Propose ensuite au plus 5 hypothèses, avec ce qui va pour et contre chacune, et cite à part le diagnostic à ne pas manquer. Termine par les examens utiles.'
      : "\nRéponds à la question posée, de façon courte et précise. Dis d'abord ce qui manque pour répondre.",
    " Pour toute dose, renvoie au RCP. N'invente rien, dis quand tu n'es pas sûr et cite tes sources.",
  ].join('');
}
