// Les blocs de signes : toutes les façons d'écrire un même signe, réunies à un seul endroit.
// « 39 », « 38,5 », « frissons », « hyperthermie », « fébrile » : c'est le bloc « fièvre ».
// Les urgences, la recherche et le résumé d'un patient lisent les mêmes blocs. Ajouter un mot ici suffit partout.
// Tourne dans le navigateur et sur le serveur. Mots proposés par Claude et par Haiku : À RELIRE PAR UN MÉDECIN.
// Un mot nié ou passé (« pas de purpura », « purpura guéri ») n'est pas compté : voir `present` dans urgences.mjs.
//
// `mots` : sur un texte sans accents, en minuscules (voir `nu`). `constante` : valeurs chiffrées, lues dans urgences.mjs,
// qui rendent le même bloc (« TA 7/4 » → hypotension). `dire` : l'alerte écrit le nom du bloc, « fièvre (39) ».
// `cherche: false` : ce nom n'apparaît pas tel quel dans les fiches, il ne sert pas à chercher.
import { MOTS } from './donnees/mots-signes.mjs';
import { nu } from './nettoyage.mjs';

export const SIGNES = {
  // ── Signes généraux
  fievre: { nom: 'fièvre', dire: true, constante: ['fievre'], mots: /(?<!\bboutons? de )\bfievre(?! (?:de foin|acheteuse|rhumat|mediterr|boutonn|periodi|recurr|jaune|typho|aphteu|q\b|de malte))|(?<!a)febril|\bfebricul|frisson|hyperthermi|\b(?:hyper)?pyrexi|\btemperature (?:elevee|haute|qui monte)|\bgrelott|\btremble(?!ment)|claque des dents|(?:front|corps|il est|elle est) (?:tres |tout )?(?:chaude?|brulante?|bouillante?)(?! au toucher)|\bbouillante? de/ },
  hypothermie: { nom: 'hypothermie', dire: true, constante: ['hypothermie'], mots: /hypothermi|\bhypo ?t\b/ },
  hypotension: { nom: 'hypotension', dire: true, constante: ['hypotension'], mots: /hypo ?ta\b|hypotens(?![a-z]* orthosta)|hypotent|hypotendu|(?:ta|pa|tension)(?: arterielle)? (?:qui )?(?:s'?effondr|chute|baisse|plonge|s'ecroule|imprenable|introuvable|(?:tres |trop )?basse(?! (?:de base|habituel)))|imprenable|(?:chute|effondrement|baisse) (?:de )?(?:la )?tension/ },
  choc: { nom: 'signes de choc', dire: true, constante: ['recoloration lente', 'lactates eleves'], mots: /marbr|collapsus|(?:etat de|en|tableau de) choc|choc (?:sept|hemorr|anaphyl|cardio|distrib|hypovol|obstruct|refract)|^choc$|recoloration (?:lente|allongee)|recolo[a-z]* (?:tres )?(?:allong|lent|augment)|\btrc (?:tres )?(?:allong|long)|lactates (?:eleves|hauts)|(?:pouls|pls) (?:filant|faible)|sueurs froides|peau moite|(?:mauvaise|mal) perfus|perfusion (?:tres )?mauvaise|mal perfuse|extremites (?:tres )?(?:froides|glacees)(?! (?:l'hiver|en hiver|au froid|depuis))|teint (?:gris|cireux)|sepsis|septicem|noradrenaline|catecholamine/ },
  tachycardie: { nom: 'tachycardie', dire: true, constante: ['tachycardie'], mots: /\btachy(?!phyl|pn|kin)|(?:coeur|pouls|pls|rythme)(?: (?:est|qui|a|bat|tape|part))* (?:tres |trop )?(?:rapide|vite|s'emballe|emballe)|palpitation|\b(?:ac)?fa rapide|\bflutter/ },
  bradycardie: { nom: 'bradycardie', dire: true, constante: ['bradycardie'], mots: /\bbrady(?!kin|psych|pn)|(?:coeur|pouls|pls|rythme)(?: (?:est|qui|a|bat))* (?:tres |trop )?(?:lente?(?:ment)?|ralenti)|\bbav ?(?:3|complet|iii)|bloc (?:av|auriculo)/ },
  respiratoire: { nom: 'gêne respiratoire', dire: true, constante: ['desaturation', 'polypnee'], mots: /dyspn|essouffl|stridor|\btirage\b|(?:il|elle|bebe|enfant|nourrisson)(?: qui)? tire\b|^tire\b|desatur|desature|sature mal|polypn|tachypn|cyanos|(?:gene|gene pour|difficulte a|mal a|peine a) respi|respire (?:mal|plus|difficil|vite)|(?:arrive|peut) (?:plus|pas a) (?:respirer|parler)|s'etouffe|\betouffe|suffo[cq]|asphyxi|hypoxi|detresse resp|manque d'air|pas assez d'air|cherche (?:son|l'|de l')air|souffle court|a bout de souffle|crise d'asthme|asthme aigu|sibilan|siffle|bronchospasm|oxygene a \d|\bo2 a \d|sous (?:o2|oxygene)|masque (?:a )?haute concentration/ },
  conscience: { nom: 'trouble de la conscience', dire: true, constante: ['glasgow bas'], mots: /confus(?!ion (?:avec|entre|possible|diagnos))|somnolen|lethargi|obnubil|stupor|\bcoma\b|comateu|inconscient|desorient|\bdelir|incoheren|ne se reveille|difficile a reveiller|dort tout le temps|ne repond (?:plus|pas)|repond (?:mal|a peine|seulement|uniquement|plus)|parle a cote|(?:perte|perdu) (?:de )?(?:conscience|connaissance)|perd (?:connaissance|conscience)|(?:troubles? de (?:la )?|fluctuations? de |alteration de (?:la )?)(?:conscience|vigilance)|syncop|evanoui|convuls|(?:crise|crises) (?:epilept|comit)|etat de mal|secousses|glasgow bas|apathique/ },
  malaise: { nom: 'malaise', cherche: false, mots: /\bmalaise|lipothym|syncop|evanoui|(?:tombee?|tombe) dans les pommes|perte de connaissance|tete qui tourne|jambes en coton|(?:ne )?(?:tient|tenir) (?:plus|pas|mal) (?:debout|sur ses jambes)|(?:ne peut (?:pas|plus)|n'arrive (?:pas|plus) a|impossible de) (?:se lever|tenir debout|se mettre debout)|se sent (?:partir|tres? mal|mal\b)|vertiges? (?:intens|et tomb)/ },
  meninge: { nom: 'syndrome méningé', dire: true, mots: /(?:raideur|rigidite)(?: a la flexion)? (?:de (?:la )?|du )?(?:nuque|nucale|cervicale|cou\b)|nuque (?:raide|bloquee|ne se plie)|kernig|brudzinski|mening|photophob/ },
  urines: { nom: 'urines effondrées', dire: true, mots: /anurie|anurique|oliguri|(?:plus|pas) (?:d'urines?|pipi|urine\b)|(?:n'urine|urine|ne pisse|pisse|ne fait) (?:presque )?(?:plus|pas)(?: pipi)?(?! (?:souvent|la nuit))|diurese (?:effondr|nulle|basse|tres basse|en chute|(?:a |< ?)?\d{1,2}\b|0)|debit urinaire (?:a )?\d{1,2}\b|urines? (?:absentes?|rares|tres peu|effondr|tres diminu)|(?:sonde|poche)(?: de sonde)? (?:vide|a sec)|0 ml|insuffisance renale aigue|\bira\b/ },
  douleur: { nom: 'douleur intense', dire: true, mots: /(?:doul[a-z]*|\bmal|crampes?)(?: [a-z']+){0,3}? (?:intens|disproport|hors de proportion|atroce|insupport|intolerab|majeur|extreme|violent|foudroy|dechirant|de dingue|\+\+)|douleurs? (?:qui )?(?:depasse|hurle|ne cede|reveille|resiste)|(?:tres|hyper|trop|extremement) ?douloureu|hyperalgi|(?:resiste|pas (?:calmee?|soulagee?)|cede pas) (?:a|par) (?:la )?morphine|hurle de douleur|reveillee? (?:la nuit )?par la douleur|\b(?:eva|evs)(?: a| :)? ?(?:[89]|10)\b(?! ?mm)|(?:en|doul[a-z]*)(?: a)? (?:[89]|10) ?(?:\/|sur) ?10/ },
  digestif: { nom: 'signes digestifs', cherche: false, mots: /vomi|nausee|rend tout|douleurs? (?:abdo|du ventre|au ventre)|mal au ventre|abdo(?:men)? (?:douloureux|en planche)|defense abdo|ventre (?:dur|rigide|de bois)|diarrhee|selles liquides|epigastralg|hematemese|melena|peritonit/ },

  // ── Peau et muqueuses
  eruption: { nom: 'éruption', mots: /eruption|erythem|rougeur|scarlat|exanthem|\brash\b|maculo-?papul|erythroderm|boutons? (?:rouges?|partout|sur (?:le |tout le )?(?:corps|ventre|torse|dos|visage))|plaques? rouges?|placards? rouges?|(?:peau|toute?)(?: est| devient)?(?: toute| tres)? rouge\b/ },
  purpura: { nom: 'purpura', dire: true, mots: /purpur(?:a|iqu)|petechi|ecchymos|taches? (?:violett|violac|pourpre)|(?:ne |n')?s'efface(?:nt)? pas|taches? rouges? qui (?:ne )?(?:partent?|disparait|disparaissent|palissent|blanchissent) pas|(?:plaques?|eruption|lesions?) hemorrag|\bbleus? (?:spontane|sans (?:choc|raison|coup|traumatisme)|partout)|hematomes? spontane/ },
  necrose: { nom: 'nécrose', mots: /necros|necroti|escarre|eschar|noiratre|\bnoirci(?:e|es|s|t)?\b|(?<!points? )(?<!points )(?<!tatouage )\bnoire?s?\b|gangren|livid|peau morte|cartonne/ },
  bulles: { nom: 'bulles', mots: /\bbulles?\b(?! (?:de savon|d'air|dans la (?:perf|seringue|tubulure)))|bulleu|cloques?|phlyctene|pemphigoide/ },
  vesicules: { nom: 'vésicules', mots: /(?<!lithiase )vesicul(?!es? (?:biliaire|enlevee|operee))|ombiliqu|petites cloques|cloques? (?:groupees|en bouquet)/ },
  pustules: { nom: 'pustules', mots: /pustul|boutons? (?:purulent|pleins? de pus|avec (?:du )?pus|(?:qui font|qui fait) du pus)|furoncl/ },
  decollement: { nom: 'décollement de la peau', mots: /decollement(?! (?:ungue|de l'ongle|sous|des ongles|de (?:la )?retine|retinien|placentaire))|(?:peau|epiderme)(?: [a-z']+){0,3} (?:s'|se )?(?:decoll|detach|gliss|arrach|(?<=s')enleve|souleve|part (?:au|a la|en))[a-z]*(?! (?:aux|des|sur les) (?:mains|doigts|pieds|paumes|plantes|talons))|(?:s'enleve|s'arrache|decolle) la peau|frottement (?:decolle|arrache)|detachement (?:cutane|epiderm|de l'epiderm)|nikolsky|lambeau|arrachement|peau a vif/ },
  muqueuses: { nom: 'atteinte des muqueuses', mots: /muqueu|\bbouche\b(?! seche)|buccal|yeux rouges?|oeil rouge|conjonctiv|levres? en sang|\bgenita|aphte|stomatit|mucite|cheilit|gingivit/ },
  oedeme: { nom: 'œdème du visage ou de la gorge', mots: /angio-? ?oedem|quincke|(?:gonfl|oedem|enfl|double de volume|boursouf)[a-z]*(?: [a-z']+){0,3} (?:visage|levres?|paupieres?|langue|face|gorge|cou|tete|yeux)\b|(?:visage|face|levres?|langue|paupieres?|gorge|yeux|tete)(?: (?:qui|a|ont|tout|toute|tres|est|sont|s'est|serree et))* (?:gonfl|oedem|double|enfl|bouffi|enorme)|gros visage|oedeme (?:facial|lingual|labial|larynge|palpebral)/ },
  urticaire: { nom: 'urticaire', mots: /\burtic(?!ant|ation)|(?:comme des |piqures? d')orties?|(?:plaques?|placards?) (?:rouges? )?(?:fugaces?|en relief|qui (?:changent de place|bougent|migrent|se deplacent|apparaissent et disparaissent))|boutons? de moustiques? geants?/ },
  saignement: { nom: 'saignement', mots: /s'arrete pas de saigner|saign|\bsang (?:dans|sur|partout)|crache (?:du|le) sang|suint[a-z]* (?:du sang|sanglant)|epistaxis|gingivorrag|menorrag|metrorrag|hemorragi(?!e (?:sous|en flamm|conjonct|retin|intra|filif))|hematuri|urines? rouge|hematemese|melena|rectorrag|hemoptys/ },
  crepitation: { nom: 'crépitations', mots: /crepit(?!a[a-z]* (?:pulmon|aux bases|des bases)|ants)|emphyseme (?:sous|sc\b)|(?:air|gaz) (?:sous (?:la )?peau|dans les (?:tissus|parties molles)|sous-?cutane)|(?:craque|craquements?|froissement|bulles d'air) sous (?:la |les )?(?:peau|doigts)|papier froisse|neige (?:sous|crissante)|peau qui (?:froisse|crisse)/ },
  extension: { nom: 'extension rapide', cherche: false, mots: /extensif|extension(?! d(?:u|e) (?:traitement|membre|genou|bras))|s'etend(?! a (?:toute )?l'equipe)|s'etale|quelques heures|\brapid|a vue d'oeil|gagne (?:du terrain|tout)|double de (?:taille|surface)|(?:s'agrandi|grossi|grandi|s'elargi|se propage|progresse|avance|evolue|monte|colonise)[a-z]*(?: [a-z']+){0,2} (?:vite|de jour en jour|(?:en|depuis) (?:\d+|quelques|une?) ?(?:h|heures?|jours?|j|nuit)\b)/ },

  // ── Terrain
  neutropenie: { nom: 'neutropénie', dire: true, constante: ['neutrophiles bas'], mots: /neutropen|aplasi|agranulocyt|(?:\bpnn\b|\bneutro[a-z]*|\bpolynucleaires|\bgb\b|globules blancs)(?: neutrophiles| sont| tres| trop| a)* (?:bas|effondr|en chute)|(?:chute|effondrement) des (?:pnn|neutro[a-z]*|polynucleaires|gb|globules blancs)|pas de (?:pnn|neutro)|0 pnn/ },
  immunodepression: { nom: 'immunodépression', cherche: false, mots: /immuno ?-?dep|immunosuppr|\bchimio|\bgreff(?:e|ee|es|ees)\b(?! (?:de peau|cutanee))|transplant|leucemi|lymphome|biotherapie|anti-?tnf|rituximab|[ck][iy]closporine|methotrexate|\bmtx\b|mycophenol|cellcept|tacrolimus oral|prograf|azathioprine|imurel|cyclophosphamide|(?:sous|par) (?:cortico[a-z]*|prednis[a-z]*|anti-?jak|jak\b)|\bcortico(?:s|ides?|therapie)? (?:au long cours|orale?s?|systemiques?|depuis)|deficit immunitaire|\bvih\b|\bsida\b|cd4 (?:bas|(?:a )?[12]?\d{1,2}\b)|splenectom/ },
  grossesse: { nom: 'grossesse', mots: /encein|(?<!masque de )(?<!desir de )(?<!projet de )(?<!apres la )(?<!apres une )(?<!apres )grossess|\d ?sa\b|semaines d'amenorrh|gestante|gravide|parturiente|\bg\dp\d\b|hcg (?:est )?(?:positi|\+)|attend un (?:petit )?(?:bebe|enfant)|(?:1er|2e|3e|premier|deuxieme|troisieme|dernier) trimestre/ },
  toutPetit: { nom: 'nourrisson de moins de 3 mois', cherche: false, mots: /nouveau-? ?nee?s?\b|\bneonat|\bnn\b(?! ?\d{3})|(?:nourrisson|bebe|\bbb\b|enfant|fille|garcon) (?:de |d'|d')?(?:\d{1,2} ?(?:j|jours|sem|semaines)\b|(?:1|2|un|deux) mois)|prematuree? (?:de|ne|a)\b|moins de (?:3|trois|2|deux|1|un) mois|\bnee? il y a \d+ (?:jours|semaines)|\ba j\d{1,2} de vie/ },
  medicament: { nom: 'médicament récent', cherche: false, mots: /medicament(?! habituel)|antibio|amox|augmentin|clamoxyl|pyostacine|bactrim|cotrimox|allopurinol|zyloric|lamotrig|lamictal|carbamaz|tegretol|phenytoin|minocycl|dapsone|\bains\b|ibuprofen|\bsous [a-z]{5}|(?:nouveau|nouvelle|nouvel) (?:traitement|ttt|medoc|molecule|prescription)|(?:traitement|ttt|medoc)s? (?:recent|debute|commence|introduit|demarre|depuis)|(?:debut|premiers jours) (?:de|du) (?:traitement|ttt)|(?:introduit|commence|debute|demarre|prescrit|initie)e?s? (?:il y a|hier|avant-hier|recemment|cette semaine|la semaine|lundi|le lundi)|prise? depuis \d/ },
  // ── Mots courants de la peau : ils n'alertent pas, ils aident à trouver la fiche.
  prurit: { nom: 'prurit', mots: /prurit|(?<!gorge qui )\bgratt(?!e l(?:e nez|es yeux))|demang/ },
  alopecie: { nom: 'alopécie', mots: /alopec|pelade|effluvium|clairsem|calviti|\bchauve|(?:perte|chute|perd|perdu)(?: (?:de|des|du|d'|ses|les|la|le))? (?:cheveu|poil|sourcil|cils?\b|barbe|capillaire)|cheveux qui (?:tombent|partent)|(?:perd|tombent|tombe)[^,]{0,12}cheveu|sans cheveu|trous? dans les cheveux/ },
  squames: { nom: 'squames', mots: /squam|pellicul|ecaill|\bpel(?:e|ent)\b|\bpelure|peau qui (?:pele|tombe)|desquam|(?:lamelles?|lambeaux|morceaux|miettes) de peau|\bepluch|peaux? mortes?/ },
  croutes: { nom: 'croûtes', mots: /crout(?!es? de (?:pain|fromage|la pizza|lait))|crouteu/ },
  xerose: { nom: 'xérose', mots: /xeros(?!tom)|peau (?:qui )?(?:tres |un peu |toute |terne et )?(?:seche|reche|dessech|rugueuse|craquel|gerce|tire\b|tiraille|se deshydrat)|secheresse (?:de la peau|cutanee)|dessechement|\btiraille|craquelee?s?|gercure|crevasse/ },
  nodule: { nom: 'nodule', mots: /nodul|\bboules?\b(?! de (?:poil|neige))|\bgrosseur|\bbosses?\b|tumefaction|masse sous|kyste|noisette sous|\bnoyau sous/ },
  hyperhidrose: { nom: 'hyperhidrose', mots: /hyperhidros|transpir(?!.{0,14}nuit)|(?:mains?|pieds|aisselles) (?:moites?|trempee?s?|qui (?:coulent|transpirent|mouillent))|sueurs? (?:excessi|palm|plant|axill|(?:abondantes? )?(?:au niveau )?(?:des|aux) (?:mains|pieds|aisselles|paumes))|coule des mains/ },
  // Blocs proposés par Haiku le 26/12/2026.
  erosion: { nom: 'érosion', mots: /erosi|(?:peau|chair) a vif|ecorch/ },
  ulcere: { nom: 'ulcère', mots: /ulcer|(?:plaie|lesion)(?: [a-z]+){0,2} qui ne (?:cicatrise|guerit|ferme) pas|plaie chronique|trou dans la peau/ },
  pigmentee: { nom: 'hyperpigmentation', mots: /hyperpigment|melasma|taches? (?:brunes?|marrons?|cafe|pigment)|peau qui (?:fonce|brunit)|pigmentation/ },
  depigmentee: { nom: 'dépigmentation', mots: /(?:de|hypo)pigment|vitiligo|leucodermi|(?:taches?|plaques?) (?:blanches?|decoloree?s?|claires?)|peau qui blanchit|perte de pigment/ },
  photosensibilite: { nom: 'photosensibilité', mots: /photo-?(?:sensib|dermatos|toxi|aggrav|allerg)|(?:sensible|reaction|reagit|allergi[a-z]*|eruption|brule vite)(?: tres)? au soleil|rougeur apres exposition/ },
  naevus: { nom: 'nævus', mots: /naevus|grains? de beaute|\bnevus/ },
  diabete: { nom: 'diabète', cherche: false, mots: /diabet|\bdt[12]\b|\bdn?id\b|insulin|metformine|hba1c a \d/ },
  anticoagulant: { nom: 'anticoagulant', cherche: false, mots: /anticoag|\bavk\b|\baod\b|heparin|lovenox|innohep|eliquis|xarelto|coumadine|previscan|warfarin/ },
  ganglions: { nom: 'adénopathie', mots: /adenopath|\badp\b|ganglion(?!s? (?:sentinelle|non palp|normaux))|(?<!pilo)(?:boules?|masses?) (?:dans le|au|du) cou/ },
  foie: { nom: 'atteinte du foie', cherche: false, mots: /hepatit|cytolyse|cholestas|\bicter|jauniss|hepatomegal|atteinte hepatique|transaminase|(?:bilan hepatique|bilan foie|foie) (?:perturb|gros|augment|touch)|\b(?:asat|alat|tgo|tgp|ggt|pal|bili(?:rubine)?)\b(?: et (?:asat|alat|pal))?[^,]{0,6}(?:\d|elev|haut|augment|x ?\d|perturb)/ },
  organe: { nom: 'atteinte d\'un organe', cherche: false, mots: /eosinophil|insuffisance renale/ },
};

/** « mains … trempe* » → expression régulière, sur un texte sans accents. */
export const enRegle = (mot) => {
  const corps = nu(mot).trim().split(/\s*…\s*/).map((bout) => bout.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-z0-9]*').replace(/ /g, ',? ')).join("(?:,? [a-z0-9']+){0,3},? ");
  return `(?<![a-z0-9])${corps}s?(?![a-z0-9])`;
};
for (const [bloc, liste] of Object.entries(MOTS)) {
  if (!SIGNES[bloc]) throw new Error(`mots-signes : bloc inconnu, ${bloc}`);
  SIGNES[bloc].mots = new RegExp(`${SIGNES[bloc].mots.source}|${liste.map(enRegle).join('|')}`);
}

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
