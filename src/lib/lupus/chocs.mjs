// Devant une hypotension : les causes de choc que nos fiches connaissent, chacune avec le signe qui y fait penser.
// Remarque de Thomas, 29/12/2026 : l'alerte montrait toujours les mêmes quatre fiches, sans l'urticaire à côté de l'anaphylaxie.
// Chaque ligne vient d'un passage de la fiche citée. Textes écrits par Claude : À RELIRE PAR UN MÉDECIN avant l'ouverture.
import { present, texteLu } from './urgences.mjs';
import { un } from './signes.mjs';

// Lu seulement sous une alerte : « choc » seul y suffit.
const CHOC = un('hypotension', 'choc', /collapsus|\bchocs?\b/);
const HYMENOPTERE = /piqure|hymenopt|guepe|abeille|frelon/;

/**
 * si : ce qui y fait penser ; fiches : [fiche, partie à ouvrir] ;
 * signes : il suffit qu'un groupe soit complet pour que la ligne passe devant.
 */
export const CAUSES_DE_CHOC = [
  { si: 'Urticaire, démangeaison, gonflement, ou aliment, médicament, piqûre juste avant', fiches: [['anaphylaxie', 'Conduite immédiate'], ['urticaire-aigue', "Critères diagnostiques de l'anaphylaxie"]],
    signes: [[un('urticaire', 'prurit', 'oedeme', 'medicament', HYMENOPTERE, /cacahuete|arachide|aliment|crustace|repas|vaccin|injection|flush/)]] },
  { si: 'Purpura, surtout avec de la fièvre', fiches: [['purpura-fulminans', "L'essentiel"]], signes: [[un('purpura', 'meninge')]] },
  { si: 'Fièvre et rougeur diffuse, tampon, plaie ou infection de la peau', fiches: [['chocs-toxiques', "L'essentiel"]], signes: [[un('fievre'), un('eruption', /rouge|erytheme|erythroderm/)], [/tampon|coupe menstru|plaie|scarlat/]] },
  { si: 'Placard très douloureux, livide ou nécrosé', fiches: [['fasciite-necrosante', "Signes d'alerte à chercher"]], signes: [[un('necrose', 'crepitation', 'douleur', /livid|cyanos|dermohypodermite|erysipele/)]] },
  { si: 'Décollement, bulles ou muqueuses atteintes', fiches: [['toxidermies', 'Première heure'], ['epidermolyse-staphylococcique', "L'essentiel"]], signes: [[un('decollement', 'bulles', 'muqueuses')]] },
  { si: 'Corticoïde pris longtemps, même en crème, en cours ou arrêté', fiches: [['corticoides-systemiques', "L'essentiel"], ['dermocorticoides', 'Quand chercher un freinage']], signes: [[/cortico|cortison|prednis|solupred|cortancyl|betameth|clobet|dermoval|diprosone/]] },
  { si: 'Eczéma avec vésicules ou érosions groupées', fiches: [['syndrome-de-kaposi-juliusberg', 'Étape 2. Chercher la gravité']], signes: [[/eczema|atopi/]] },
  { si: 'Rougeur de presque toute la peau', fiches: [['erythrodermie', "Tableaux à reconnaître dans l'heure"]], signes: [[/erythroderm|tout le corps|toute la peau/]] },
  { si: 'Brûlure étendue', fiches: [['brulures', 'Complications précoces']], signes: [[/brulures?\b|ebouillant|incendie/]] },
  { si: 'Enfant avec fièvre qui dure, yeux et lèvres rouges', fiches: [['maladie-de-kawasaki', 'Kawasaki avec choc'], ['covid-19-manifestations-cutanees', 'Syndrome inflammatoire multisystémique pédiatrique (PIMS, MIS-C)']], signes: [[un('toutPetit', /bebe|nourrisson|enfant|garcon|fille/), un('fievre')]] },
  { si: 'Collapsus sans urticaire, surtout après une piqûre d’hyménoptère', fiches: [['mastocytoses', "L'essentiel"]], signes: [[HYMENOPTERE], [/mastocyt/]] },
  { si: 'Nécrose chez un patient neutropénique', fiches: [['ecthyma-gangrenosum', "L'essentiel"]], signes: [[un('neutropenie')]] },
];

/** Ces causes n'ont pas de fiche sur le site : on les nomme, pour ne pas laisser croire que la liste est complète. */
export const CHOC_HORS_PEAU = 'Pense aussi à une cause sans rapport avec la peau : sepsis d’un autre foyer, hémorragie, déshydratation, cause cardiaque, embolie pulmonaire.';

/** Les causes à montrer, celles dont le patient a un signe d'abord ; null s'il n'y a pas de signe de choc. */
export function causesDeChoc(texte) {
  const t = texteLu(texte);
  if (!present(t, CHOC)) return null;
  const lues = CAUSES_DE_CHOC.map((c) => ({ si: c.si, fiches: c.fiches, vu: c.signes.some((groupe) => groupe.every((g) => present(t, g))) }));
  return [...lues.filter((c) => c.vu), ...lues.filter((c) => !c.vu)];
}
