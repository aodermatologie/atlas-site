// Ordonnances types, pré-remplies, sans nom de prescripteur ni cachet : le prescripteur vérifie, complète et signe.
// Chaque ordonnance s'affiche sur /ordonnances/<slug>/ ; la page /ordonnances/ les regroupe par médicament.
//
// Dans le texte d'une ligne, {nom} est remplacé par la valeur d'un réglage (liste déroulante au-dessus de l'ordonnance) :
//   {dose} et {dose-lettres} : réglage « dose » (valeur, et valeur en toutes lettres) ;
//   {jour} et {lendemain} : réglage « jour » (jour choisi, et jour suivant pour une prise 24 heures après) ;
//   {duree} : réglage « duree ».
// Les références [n] renvoient à la liste « sources », numérotée comme dans la fiche du médicament.

export interface Option {
  valeur: string;
  lettres?: string;
}

export interface Reglage {
  id: 'dose' | 'jour' | 'duree';
  libelle: string;
  options: Option[];
  defaut?: string; // sans défaut, l'ordonnance garde un blanc « ……… » à remplir
}

export interface Ligne {
  texte: string;
  rubrique?: boolean; // intertitre (« Biologie », « Imagerie »)
  optionnelle?: 'cochee' | 'decochee'; // ligne à cocher : une ligne décochée n'est pas imprimée
  note?: string; // aide affichée à l'écran seulement
  compte?: false; // ligne qui n'est pas une prescription (durée, rythme) : hors du nombre de lignes prescrites
}

export interface Ordonnance {
  slug: string;
  titre: string;
  bouton: string; // libellé court, dans la liste des ordonnances
  medicament: { id: string; nom: string };
  aide: string; // affichée à l'écran seulement
  reglages: Reglage[];
  lignes: Ligne[];
  sources: { numero: number; texte: string; href: string }[];
  misAJour: string;
}

export const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

const SOURCES_MTX = {
  rcp: { numero: 1, texte: 'RCP de Metoject, solution injectable en seringue préremplie (base de données publique des médicaments, mis à jour le 2 octobre 2026)', href: 'https://base-donnees-publique.medicaments.gouv.fr/affichageDoc.php?specid=64951170&typedoc=R' },
  rcpStylo: { numero: 2, texte: 'RCP de Metoject, solution injectable en stylo prérempli (mis à jour le 20 novembre 2026)', href: 'https://base-donnees-publique.medicaments.gouv.fr/affichageDoc.php?specid=64019846&typedoc=R' },
  francaises: { numero: 4, texte: 'Recommandations françaises 2025 sur les traitements systémiques du psoriasis (Masson Regnault et al., JEADV 2026)', href: 'https://www.sfdermato.org/upload/recommandations/105_jdv-40-963.pdf' },
  euroguiderm: { numero: 5, texte: 'EuroGuiDerm, traitement systémique du psoriasis (2023, mise à jour partielle 2025)', href: 'https://www.guidelines.edf.one/guidelines/psoriasis-guideline' },
  grossesse: { numero: 6, texte: 'SFD, fiche méthotrexate : adulte en âge de procréer, grossesse et allaitement (Defrance, Beylot-Barry)', href: 'https://document.sfdermato.org/groupe/centre-de-preuves/outils/fiches-grossesses/medicaments/mtx.pdf' },
  ansm: { numero: 7, texte: 'ANSM, méthotrexate par voie orale : carte patient et brochure pour éviter les surdosages', href: 'https://ansm.sante.fr/actualites/medicaments-a-base-de-methotrexate-par-voie-orale-imeth-novatrex-et-generiques-une-carte-patients-et-une-brochure-professionnels-de-sante-pour-eviter-les-surdosages' },
};

const MTX = { id: 'methotrexate', nom: 'Méthotrexate' };

export const ORDONNANCES: Ordonnance[] = [
  {
    slug: 'methotrexate-bilan-initial',
    titre: 'Bilan avant méthotrexate',
    bouton: 'Bilan initial',
    medicament: MTX,
    aide: 'Bilan du RCP, à compléter selon le contexte. Les scores de fibrose (FIB-4, APRI) se calculent avec l’âge, les transaminases et les plaquettes de ce bilan [4].',
    reglages: [],
    lignes: [
      { texte: 'Biologie', rubrique: true },
      { texte: 'Hémogramme avec plaquettes' },
      { texte: 'ASAT, ALAT, bilirubine, albumine' },
      { texte: 'Créatininémie avec estimation du débit de filtration glomérulaire' },
      { texte: 'Sérologie VIH', optionnelle: 'decochee', note: 'Psoriasis : demandée avant tout traitement systémique par les recommandations françaises [4].' },
      { texte: 'Sérologies des hépatites B (antigène HBs, anticorps anti-HBc et anti-HBs) et C', optionnelle: 'decochee', note: 'Hépatites virales : si le contexte le justifie [1].' },
      { texte: 'Test de libération de l’interféron gamma (IGRA)', optionnelle: 'decochee', note: 'Tuberculose : si le contexte le justifie [1].' },
      { texte: 'β-hCG plasmatiques', optionnelle: 'decochee', note: 'Femme en âge de procréer : éliminer une grossesse avant de commencer [1, 6].' },
      { texte: 'Imagerie', rubrique: true },
      { texte: 'Radiographie thoracique de face', optionnelle: 'cochee', note: 'Demandée par le RCP [1].' },
    ],
    sources: [SOURCES_MTX.rcp, SOURCES_MTX.francaises, SOURCES_MTX.grossesse],
    misAJour: '2026-12-20',
  },
  {
    slug: 'methotrexate',
    titre: 'Méthotrexate sous-cutané',
    bouton: 'Traitement',
    medicament: MTX,
    aide: 'Une seule injection par semaine, le même jour, écrit en toutes lettres avec la dose [7]. Dans le psoriasis, 15 mg en général et 20 mg si besoin [5] ; le RCP commence à 7,5 mg après une dose test [2]. Dose divisée par deux si la clairance de la créatinine est entre 30 et 59 mL/min [1, 2, 5]. Acide folique 24 heures après [5].',
    reglages: [
      {
        id: 'dose',
        libelle: 'Dose par semaine',
        defaut: '15',
        options: [
          { valeur: '7,5', lettres: 'sept milligrammes et demi' },
          { valeur: '10', lettres: 'dix milligrammes' },
          { valeur: '12,5', lettres: 'douze milligrammes et demi' },
          { valeur: '15', lettres: 'quinze milligrammes' },
          { valeur: '17,5', lettres: 'dix-sept milligrammes et demi' },
          { valeur: '20', lettres: 'vingt milligrammes' },
          { valeur: '22,5', lettres: 'vingt-deux milligrammes et demi' },
          { valeur: '25', lettres: 'vingt-cinq milligrammes' },
        ],
      },
      { id: 'jour', libelle: 'Jour de l’injection', options: JOURS.map((valeur) => ({ valeur })) },
      { id: 'duree', libelle: 'Durée', defaut: '3 mois', options: [{ valeur: '1 mois' }, { valeur: '3 mois' }] },
    ],
    lignes: [
      { texte: 'Méthotrexate {dose} mg, solution injectable en stylo prérempli : une injection sous-cutanée de {dose} mg ({dose-lettres}) une fois par semaine, chaque {jour}. Jamais tous les jours.' },
      { texte: 'Acide folique 5 mg, comprimé : un comprimé une fois par semaine, chaque {lendemain}, 24 heures après le méthotrexate.' },
      { texte: 'Traitement pour {duree}.', compte: false },
    ],
    sources: [SOURCES_MTX.rcp, SOURCES_MTX.rcpStylo, SOURCES_MTX.euroguiderm, SOURCES_MTX.ansm],
    misAJour: '2026-12-20',
  },
  {
    slug: 'methotrexate-surveillance',
    titre: 'Surveillance du méthotrexate',
    bouton: 'Surveillance',
    medicament: MTX,
    aide: 'Rythme d’EuroGuiDerm (psoriasis) [5]. Le RCP est plus rapproché pour l’hémogramme : chaque semaine pendant 2 semaines, toutes les 2 semaines le mois suivant, puis au moins tous les mois pendant 6 mois [1]. Rapprocher aussi après une hausse de dose et chez le sujet âgé [2].',
    reglages: [{ id: 'duree', libelle: 'Durée', defaut: '1 an', options: [{ valeur: '6 mois' }, { valeur: '1 an' }] }],
    lignes: [
      { texte: 'Hémogramme avec plaquettes' },
      { texte: 'ASAT, ALAT' },
      { texte: 'Créatininémie avec estimation du débit de filtration glomérulaire' },
      { texte: 'À faire 2 semaines après le début, puis toutes les 4 semaines pendant 2 mois, puis tous les 3 mois, pendant {duree}.', compte: false },
    ],
    sources: [SOURCES_MTX.rcp, SOURCES_MTX.rcpStylo, SOURCES_MTX.euroguiderm],
    misAJour: '2026-12-20',
  },
];

export const parMedicament = () => {
  const groupes = new Map<string, { medicament: Ordonnance['medicament']; ordonnances: Ordonnance[] }>();
  for (const o of ORDONNANCES) {
    const g = groupes.get(o.medicament.id) ?? { medicament: o.medicament, ordonnances: [] };
    g.ordonnances.push(o);
    groupes.set(o.medicament.id, g);
  }
  return [...groupes.values()];
};
