// Les blocs de signes : toutes les façons d'écrire un même signe, réunies à un seul endroit.
// « 39 », « 38,5 », « frissons », « hyperthermie », « fébrile » : c'est le bloc « fièvre ».
// Les urgences, la recherche et le résumé d'un patient lisent les mêmes blocs. Ajouter un mot ici suffit partout.
// Tourne dans le navigateur et sur le serveur. Listes écrites par Claude : À RELIRE PAR UN MÉDECIN.
//
// `mots` : sur un texte sans accents, en minuscules (voir `nu`). `constante` : valeurs chiffrées, lues dans urgences.mjs,
// qui rendent le même bloc (« TA 7/4 » → hypotension). `dire` : l'alerte écrit le nom du bloc, « fièvre (39) ».
// `cherche: false` : ce nom n'apparaît pas tel quel dans les fiches, il ne sert pas à chercher.
import { nu } from './nettoyage.mjs';

export const SIGNES = {
  // ── Signes généraux
  fievre: { nom: 'fièvre', dire: true, constante: ['fievre'], mots: /(?<!\bboutons? de )\bfievre(?! (?:mediterr|boutonn|periodi|recurr|jaune|typho|aphteu|q\b|de malte))|(?<!a)febril|\bfebricul|frisson|hyperthermi|\b(?:hyper)?pyrexi|\btemperature (?:elevee|haute|qui monte)|\bgrelott|\btremble(?!ment)|claque des dents|front (?:chaud|brulant)/ },
  hypothermie: { nom: 'hypothermie', dire: true, constante: ['hypothermie'], mots: /hypothermi/ },
  hypotension: { nom: 'hypotension', dire: true, constante: ['hypotension'], mots: /hypota\b|hypotens(?![a-z]* orthosta)|hypotent|hypotendu|(?:ta|pa|tension) (?:effondr|imprenable|basse|tres basse|qui (?:chute|baisse|s'effondre))|imprenable|(?:chute|effondrement|baisse) (?:de )?(?:la )?tension/ },
  choc: { nom: 'signes de choc', dire: true, constante: ['recoloration lente', 'lactates eleves'], mots: /marbr|collapsus|(?:etat de|en) choc|choc (?:sept|hemorr|anaphyl|cardio)|recoloration (?:lente|allongee)|recolo[a-z]* (?:tres )?(?:allong|lent|augment)|lactates (?:eleves|hauts)|(?:pouls|pls) (?:filant|faible)|sueurs froides|teint (?:gris|cireux)|sepsis|septicem|noradrenaline|catecholamine/ },
  tachycardie: { nom: 'tachycardie', dire: true, constante: ['tachycardie'], mots: /tachycard/ },
  bradycardie: { nom: 'bradycardie', dire: true, constante: ['bradycardie'], mots: /bradycard/ },
  respiratoire: { nom: 'gêne respiratoire', dire: true, constante: ['desaturation', 'polypnee'], mots: /dyspn|essouffl|stridor|\btirage\b|\btire\b|desatur|desature|sature mal|polypn|tachypn|cyanos|(?:gene|gene pour|difficulte a|mal a|peine a) respir|respire (?:mal|plus|difficil)|(?:arrive|peut) (?:plus|pas a) respirer|s'etouffe|\betouffe|detresse resp|manque d'air|sibilan|bronchospasm|oxygene a \d|\bo2 a \d|sous (?:o2|oxygene)|masque (?:a )?haute concentration/ },
  conscience: { nom: 'trouble de la conscience', dire: true, constante: ['glasgow bas'], mots: /confus(?!ion (?:avec|entre|possible|diagnos))|somnolen|lethargi|obnubil|\bcoma\b|comateu|inconscient|desorient|\bdelir|ne se reveille|ne repond (?:plus|pas)|perte de (?:conscience|connaissance)|perd (?:connaissance|conscience)|syncope|convuls|glasgow bas|apathique/ },
  malaise: { nom: 'malaise', cherche: false, mots: /\bmalaise|tete qui tourne|ne tient (?:plus|pas) debout|tient mal debout|se sent partir/ },
  meninge: { nom: 'syndrome méningé', dire: true, mots: /raideur (?:de (?:la )?)?nuque|nuque raide|meninge|photophob/ },
  urines: { nom: 'urines effondrées', dire: true, mots: /anurie|anurique|oliguri|n'urine (?:plus|pas)|(?:plus|pas) d'urines?|diurese (?:effondr|nulle|basse|tres basse|en chute)|insuffisance renale aigue/ },
  douleur: { nom: 'douleur intense', dire: true, mots: /doul[a-z]* (?:tres |trop |vraiment )?(?:intens|disproport|atroce|insupport|majeur|extreme|\+\+)|(?:tres|hyper|trop|extremement) ?douloureu|hyperalgi|(?:resiste|pas (?:calmee?|soulagee?)) (?:a|par) (?:la )?morphine|hurle de douleur|eva a (?:[89]|10)/ },
  digestif: { nom: 'signes digestifs', cherche: false, mots: /vomi|douleurs? abdominale|mal au ventre|diarrhee/ },

  // ── Peau et muqueuses
  eruption: { nom: 'éruption', mots: /eruption|erythem|rougeur|scarlat|exanthem|\brash\b|maculo-?papul|erythroderm|boutons partout/ },
  purpura: { nom: 'purpura', dire: true, mots: /purpur(?:a|iqu)|petechi|ecchymos|taches? (?:violett|violac|pourpre)|(?:ne |n')?s'effacent? pas/ },
  necrose: { nom: 'nécrose', mots: /necros|necroti|escarre|noiratre|(?<!points? )(?<!points )(?<!tatouage )\bnoire?s?\b|gangren|livid|peau morte|cartonne/ },
  bulles: { nom: 'bulles', mots: /\bbulles?\b|bulleu|cloques?|phlyctene/ },
  vesicules: { nom: 'vésicules', mots: /vesicul|ombiliqu/ },
  pustules: { nom: 'pustules', mots: /pustul/ },
  decollement: { nom: 'décollement de la peau', mots: /decollement(?! (?:ungue|de l'ongle|sous|des ongles))|(?:peau|epiderme).{0,14}(?:decoll|arrach|s'enleve|part au frott)|nikolsky|lambeau|arrachement/ },
  muqueuses: { nom: 'atteinte des muqueuses', mots: /muqueu|\bbouche\b|buccal|yeux rouges?|oeil rouge|conjonctivit|levres? en sang|\bgenital/ },
  oedeme: { nom: 'œdème du visage ou de la gorge', mots: /angio-?oedeme|quincke|(?:gonfl|oedeme|double de volume)[a-z]*(?: [a-z']+){0,3} (?:visage|levres?|paupieres?|langue|face|gorge|cou)\b|(?:visage|face|levres?|langue|paupieres?|gorge) (?:qui |tout |tres |est )?(?:gonfl|oedem|double)/ },
  urticaire: { nom: 'urticaire', mots: /urticar|urticair|urticaria/ },
  saignement: { nom: 'saignement', mots: /saigne|epistaxis|gingivorrag|hemorragie(?! (?:sous|en flamm|conjonct|retin|intra|filif))|hematuri|urines? rouge|hematemese|melena|rectorrag|hemoptys/ },
  crepitation: { nom: 'crépitations', mots: /crepit/ },
  extension: { nom: 'extension rapide', cherche: false, mots: /extensif|extension|s'etend|s'etale|quelques heures|\brapid/ },

  // ── Terrain
  neutropenie: { nom: 'neutropénie', dire: true, mots: /neutropen|aplasi|agranulocyt|\bpnn\b.{0,8}\b[0-4]?\d\d\b(?! ?%)/ },
  immunodepression: { nom: 'immunodépression', cherche: false, mots: /immunodep|immunosuppr|\bchimio|\bgreff(?:e|ee|es|ees)\b(?! (?:de peau|cutanee))|leucemi|lymphome|biotherapie|anti-?tnf|rituximab|ciclosporine|methotrexate|\bmtx\b|mycophenol|tacrolimus oral|azathioprine|cyclophosphamide|(?:sous|par) (?:cortico[a-z]*|prednis[a-z]*)|\bcortico(?:ide|therapi)[a-z]* (?:au long cours|orale?|systemique|depuis)|\bvih\b|\bsida\b|splenectom/ },
  grossesse: { nom: 'grossesse', mots: /encein|grossess|\d ?sa\b|semaines d'amenorrh/ },
  toutPetit: { nom: 'nourrisson de moins de 3 mois', cherche: false, mots: /nouveau-?nee?\b|(?:nourrisson|bebe|enfant|fille|garcon) (?:de |d'|d')?(?:\d{1,2} (?:jours|semaines)|(?:1|2|un|deux) mois)/ },
  medicament: { nom: 'médicament récent', cherche: false, mots: /medicament|antibio|amox|bactrim|cotrimox|allopurinol|lamotrig|carbamaz|phenytoin|minocycl|dapsone|\bains\b|ibuprofen|\bsous [a-z]{5}/ },
  // ── Mots courants de la peau : ils n'alertent pas, ils aident à trouver la fiche.
  prurit: { nom: 'prurit', mots: /prurit|\bgratt|se gratte|demang|pruriteu/ },
  alopecie: { nom: 'alopécie', mots: /alopec|(?:perte|chute) (?:de |des |du )?(?:cheveu|poil)|(?:perd|tombent|tombe).{0,12}cheveu|cheveux qui tombent|calviti|\bchauve/ },
  squames: { nom: 'squames', mots: /squam|pellicul|\bpele\b|peau qui (?:pele|tombe)|desquam/ },
  croutes: { nom: 'croûtes', mots: /crout/ },
  xerose: { nom: 'xérose', mots: /xeros|peau (?:tres )?seche|secheresse (?:de la peau|cutanee)/ },
  nodule: { nom: 'nodule', mots: /nodul|\bboules?\b|\bgrosseur|\bbosses?\b/ },
  hyperhidrose: { nom: 'hyperhidrose', mots: /hyperhidros|transpir(?!.{0,14}nuit)|mains? moites?/ },
  organe: { nom: 'atteinte d\'un organe', cherche: false, mots: /adenopath|ganglion|transaminase|hepatit|cytolyse|eosinophil|insuffisance renale/ },
};

const NOMS = Object.keys(SIGNES);

/** Une règle qui accepte n'importe lequel de ces blocs, ou une expression en plus : un('fievre', 'choc', /s'etend/). */
export const un = (...blocs) => new RegExp(blocs.map((b) => {
  if (b instanceof RegExp) return b.source;
  if (!SIGNES[b]) throw new Error(`bloc de signes inconnu : ${b}`);
  return [SIGNES[b].mots.source, ...(SIGNES[b].constante ?? []).map((c) => `(?<=¶.*)\\b${c}\\b`)].join('|'); // après « ¶ » : les constantes traduites en mots
}).join('|'));

/** Le bloc auquel appartient un mot lu dans le message : « 39 », « frissons » → fièvre. */
export function blocDe(mot, parmi = NOMS) {
  const t = nu(mot);
  return parmi.find((n) => SIGNES[n].constante?.includes(t) || SIGNES[n].mots.test(t)) ?? null;
}
