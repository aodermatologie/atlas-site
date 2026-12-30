// La chaîne de Lupus, côté serveur :
//   nettoyage → urgences (règles) → Haiku en tête : que veut la personne, est-ce le même problème, première phrase → recherche (mots-clés + sens, verrou sur les médicaments) → 15 candidats
//   → le modèle choisit un numéro, et relit le message pour les urgences → le site affiche le texte exact.
// Sans modèle ou sans service de recherche, elle continue par règles et mots-clés.
import fs from 'node:fs';
import path from 'node:path';
import { causesDeChoc } from './chocs.mjs';
import { CAS, LESION, lacunes, situationsPossibles, SITUATIONS } from './cas.mjs';
import { adaptees, estRelue, lignesPour } from './doses.mjs';
import { Ecriture, remplace } from './ecriture.mjs';
import { accroche, alerteDuFil, dejaDit, estQuestion, faitsOublies, parleDuPatient, patientDe, rappelDuFil, repartDeZero, sansDemande, sansTerrain, seSuffit } from './fil.mjs';
import { aiguille, choisit, proposePistes, configModele, reecrit, relitPistes, relitUrgence } from './modele.mjs';
import { appliquePseudo, nettoie, nu, sansDoute } from './nettoyage.mjs';
import { candidats, fusionne, mots, MotsCles, NB_CANDIDATS } from './recherche.mjs';
import { jetons, Reperage } from './reperage.mjs';
import { Sens } from './sens.mjs';
import { SensApi } from './sensApi.mjs';
import { SIGNES } from './signes.mjs';
import { lireUrgence, present, signesLus } from './urgences.mjs';

const DEMANDE_DOSE = /combien|poso|\bdos[ea]|\bmg\b|rythme|clairance|schema/;
// Moins net : « prise de sang avant de commencer l'isotrétinoïne » demande un bilan, pas une dose.
const PEUT_ETRE_DOSE = /mettre|prescri|adapt|je peux|debut|commenc|donner/;
const AUTRE_QUE_DOSE = /contracep|(?:et|sous) (?:la |une )?pilule|prevention|paternit|desir d'enfant|contre-?indic|effets? |tolerance|surveill|bilan|interaction|vaccin|prise de (?:sang|poids)|conjonctiv|alcool|mecanisme|efficac/;
/** « Contraception, combien de temps ? » demande une durée, pas une dose. */
const demandeDose = (t) => DEMANDE_DOSE.test(AUTRE_QUE_DOSE.test(t) ? t.replace(/combien de (?:temps|mois|semaines|jours|ans)/g, ' ') : t);
const CHERCHE_DIAGNOSTIC = /\b(diagnostic|quoi evoquer|j'evoque|hypothes|pense a quoi|c'est quoi)\b/;

const DE_LA_PEAU = new Set(['eruption', 'purpura', 'bulles', 'vesicules', 'decollement', 'urticaire']);
/** Le nom médical des signes écrits autrement (« 39 », « cloques ») : les fiches, elles, écrivent « fièvre », « bulles ». */
const enClair = (a) => a.signes.filter((x) => SIGNES[x.id].cherche !== false && !a.t.includes(nu(x.nom))).map((x) => x.nom).join(' ');

/** « Merci », « ok super » : reconnu même quand le modèle se tait. */
const POLI = /^(?:(?:ok|d'accord|super|parfait|top|merci|bonjour|bonsoir|salut|coucou|beaucoup|bien|tres|compris|encore|lupus)[\s,.!]*)+$/;
/** « Quel traitement ? », « que faire ? » : on demande comment soigner. */
const SOIGNER = /\btrait|therapeut|conduite|\bcat\b|(?:que|quoi) faire|prescri|soign|soulag|quelle creme|quel(?:le)? (?:pommade|local)/;
const SECTION_SOIN = /^traitement|^prise en charge|^conduite|^strategie|therapeut/;
const POLITESSE = /\b(?:(?:est-ce que )?(?:je|on) peu(?:x|t)|puis-je|peut-on|prescri\w*|donner|mettre|un patient|une patiente|le patient|la patiente)\b/g; // « puis-je prescrire » ramènerait les passages d'ordonnance
const DEBUT = 45; // mots montrés au modèle pour chaque passage
const FENETRE = 30; // et autour de ce qu'on cherche, si c'est plus loin
const AVANT = 8;
const RARE = 2.5;
const RESUME = /^(?:l.essentiel|messages? |information du patient|a ne pas faire|erreurs a eviter|education|conseils )/; // parlent de tout : un second extrait les ferait préférer au passage précis
const TROUVEES = 8; // fiches ajoutées par la recherche à celles que le modèle a nommées : la bonne est dans les dix premières 54 fois sur 60
const PROCHES = 4; // deux maladies qui se citent dans quatre passages de leurs fiches se discutent ensemble (zona et varicelle : 29 ; psoriasis et gale : 2)

const premiersMots = (t, n) => { const m = t.split(' '); return m.length > n ? `${m.slice(0, n).join(' ')}…` : t; };

export function lireDonnees(racine = process.cwd()) {
  const lire = (f) => JSON.parse(fs.readFileSync(path.join(racine, 'src/lib/lupus/donnees', f), 'utf8'));
  return { ...lire('passages.json'), alias: lire('alias-maladies.json'), medicaments: lire('medicaments.json'), doses: lire('doses.json'), abreviations: lire('abreviations.json') };
}

export class Lupus {
  /**
   * @param {ReturnType<typeof lireDonnees>} donnees
   * @param {{ essai?: boolean, modele?: ReturnType<typeof configModele>, sens?: { adresse?: string, jeton?: string }, fetch?: typeof fetch }} options
   *   essai : montre aussi les doses non relues, avec leur étiquette (mode réservé au coffre-fort)
   */
  constructor(donnees, { essai = false, modele = configModele({}), sens = {}, fetch: appel } = {}) {
    this.fiches = donnees.fiches;
    this.modele = modele;
    this.options = appel ? { fetch: appel } : {};
    this.reperage = new Reperage(donnees);
    this.doses = donnees.doses.filter((l) => essai || estRelue(l)).map((l, i) => ({ ...l, i }));
    this.documents = [
      ...donnees.passages.map((p) => ({ type: 'passage', fiche: p.fiche, ...p, titre: `${this.fiches[p.fiche].nom} : ${p.h2}${p.h3 ? ` > ${p.h3}` : ''}` })),
      ...this.doses.map((l) => ({ type: 'dose', fiche: l.fiche, ligne: l, titre: `${l.molecule} ${l.maladie} ${l.qui}`, texte: l.dose || l.note.replace(/^RCP : /, '') })),
    ];
    this.nbPassages = donnees.passages.length;
    this.motsCles = new MotsCles(this.documents);
    const medicaments = new Map(Object.entries(donnees.medicaments.autres));
    for (const [n, m] of Object.entries(donnees.medicaments.tableau)) medicaments.set(n, m[0]);
    this.ecriture = new Ecriture({ textes: this.documents.flatMap((d) => [d.titre, d.texte]), maladies: this.reperage.maladies.keys(), medicaments, abreviations: donnees.abreviations ?? {} });
    const Recherche = sens?.cle ? SensApi : Sens;
    this.sens = new Recherche(this.documents.map((d) => (d.type === 'dose' ? `${this.etiquette(d)} ${d.texte}` : `${d.titre}. ${d.texte.split(' ').slice(0, 110).join(' ')}`)), { ...sens, ...this.options });
  }

  etiquette(d) {
    if (d.type === 'dose') return `Tableau des doses : ${d.ligne.molecule} ; ${d.ligne.maladie} ; ${d.ligne.qui}`;
    return `Fiche ${this.fiches[d.fiche].nom} > ${d.h2}${d.h3 ? ` > ${d.h3}` : ''}`;
  }

  /** Ce que le navigateur reçoit d'un passage. Le texte complet est lu dans la page de la fiche. */
  passage(d) {
    const f = this.fiches[d.fiche];
    return { fiche: d.fiche, nom: f.nom, relue: f.relue, h2: d.h2, h3: d.h3, ancre: d.ancre, extrait: premiersMots(d.texte, 60) };
  }

  passageDe(fiche, titre) {
    const de = this.documents.slice(0, this.nbPassages).filter((d) => d.fiche === fiche);
    const d = de.find((x) => titre && (x.h3 === titre || (!x.h3 && x.h2 === titre))) ?? de[0];
    return d ? this.passage(d) : null;
  }

  /** Maladies et médicaments nommés dans un texte, fautes et abréviations lues. */
  noms(texte) {
    const j = jetons(this.ecriture.lit(texte).t);
    const maladies = this.reperage.maladiesDe(j);
    return { maladies: maladies.noms, fiches: maladies.fiches, molecules: this.reperage.moleculesDe(j), autre: this.reperage.autreMedicament(j)?.molecule ?? null };
  }

  /**
   * Relie un message à la discussion. Le modèle dit si c'est le même problème et écrit la question complète ;
   * les règles vérifient qu'il n'a ajouté ni maladie, ni médicament, ni chiffre, et prennent le relais s'il se tait.
   * @param {string} message
   * @param {import('./fil.mjs').Tour[]} fil
   * @param {boolean} force la personne a dit « c'est le même problème »
   * @param {Awaited<ReturnType<typeof aiguille>> | null} propose ce que l'aiguilleur a compris ; null s'il se tait
   * @returns {Promise<{ lien: 'question' | 'precision' | 'autre', sujet: string, patient: string, dose?: boolean, cible?: string[], fond?: string[], seul?: boolean }>}
   *   dose : le message en demande une ; cible : la maladie dont parle ce message ; fond : celles dont on parlait avant ; seul : il se comprend sans la suite
   */
  async relie(message, fil, force, propose = null) {
    const t = nu(this.ecriture.lit(message).t);
    const m = this.noms(message);
    const tours = fil.map((x) => ({ ...x, noms: this.noms(x.sujet), vus: this.noms(x.montre ?? '') }));
    const connus = { fiches: new Set(tours.flatMap((x) => [...x.noms.fiches, ...x.vus.fiches])), molecules: new Set(tours.flatMap((x) => [x.noms, x.vus].flatMap((n) => [...n.molecules, n.autre])).filter(Boolean)) };
    const patient = patientDe(fil);
    if (!force && repartDeZero(message, patient)) return { lien: 'autre', sujet: message, patient: '' };

    const nomme = m.maladies.length > 0 || m.molecules.length > 0 || m.autre;
    const dejaNomme = m.fiches.some((f) => connus.fiches.has(f)) || [...m.molecules, m.autre].some((x) => connus.molecules.has(x));
    const tenu = force || dejaNomme || (!nomme && (t.split(' ').length <= 3 || /^(?:et|mais|si|chez|pour|avec|sans|pas|oui|non|il|elle|son|sa|ses|aucun|depuis|apres)\b/.test(t)));

    if (!tenu && (propose ? propose.lien === 'autre' : this.#sansRapport(m, connus, patient, t))) return { lien: 'autre', sujet: message, patient: '' };
    const lien = propose && propose.lien !== 'autre' ? propose.lien : estQuestion(t) ? 'question' : 'precision';
    // « contraception ? » après une dose d'isotrétinoïne ne demande pas la dose une seconde fois.
    const dose = demandeDose(t) || ((m.molecules.length > 0 || (tours.at(-1).voie === 'dose' && parleDuPatient(t))) && !AUTRE_QUE_DOSE.test(t));
    // « et la gale ? » après un psoriasis : la réponse porte sur la gale. Le reste n'est que le terrain. Mais Raynaud après une sclérodermie en fait partie.
    const maladie = (f) => !this.fiches[f].traitement;
    const nouvelles = m.fiches.filter((f) => maladie(f) && !connus.fiches.has(f));
    const cible = nouvelles.length && !nouvelles.some((f) => [...connus.fiches].some((g) => maladie(g) && this.#proches(f, g))) && !/\b(?:versus|vs|diff|differences?|distinguer|ou)\b/.test(t) ? { cible: m.fiches.filter(maladie), fond: [...connus.fiches].filter((f) => maladie(f) && !m.fiches.includes(f)), seul: seSuffit(t) && !m.molecules.length && !dose } : {};
    // Le patient se complète mot pour mot : rien de ce que la personne a écrit ne doit se perdre.
    if (lien === 'precision' && patient) {
      const p = accroche(patient, message);
      // « …, quel traitement ? », puis « il a 8 mois » : on demande toujours le traitement.
      const reste = tours.at(-1).sujet.startsWith(patient) ? tours.at(-1).sujet.slice(patient.length) : '';
      return { lien, sujet: `${p}${reste}`, patient: p, dose, ...cible };
    }
    const complet = propose && propose.lien !== 'autre' ? this.#verifieComplet(propose.complet, message, tours, m) : null;
    let sujet = complet ?? this.#compose(message, m, tours, patient);
    const s = this.noms(sujet);
    if (s.molecules.length || s.autre) sujet = [sujet, ...faitsOublies(sujet, fil)].join(', ');
    // « Kawasaki, critères ? », puis un enfant décrit : la discussion porte maintenant sur ce patient.
    return { lien, dose, ...cible, sujet, patient: !patient && lien === 'precision' && CAS.test(t) && LESION.test(t) ? message : patient };
  }

  /** Sans modèle : une maladie nommée, ou un médicament, qui n'a rien à voir avec celle dont on parle. */
  #sansRapport(m, connus, patient, t) {
    if (patient || !connus.fiches.size || /^(?:et|ou|versus|vs|difference)\b/.test(t)) return false;
    if (m.fiches.some((f) => !this.fiches[f].traitement)) return true;
    const lignes = this.doses.filter((l) => m.molecules.includes(l.base));
    return lignes.length > 0 && !lignes.some((l) => connus.fiches.has(l.fiche));
  }

  /** Nombre de passages d'une fiche qui citent un de ces noms. */
  #cite(fiche, noms) {
    this.textes ??= new Map();
    if (!this.textes.has(fiche)) this.textes.set(fiche, this.documents.slice(0, this.nbPassages).filter((d) => d.fiche === fiche).map((d) => ` ${jetons(`${d.h2} ${d.h3 ?? ''} ${d.texte}`)} `));
    const cherche = noms.map((n) => ` ${jetons(n)} `);
    return this.textes.get(fiche).filter((t) => cherche.some((n) => t.includes(n))).length;
  }

  #nomsDe(fiche) { return [...this.reperage.maladies].filter(([, f]) => f.length === 1 && f[0] === fiche).map(([n]) => n); }

  /** Deux maladies qui se discutent ensemble : leurs fiches se citent souvent. */
  #proches(f, g) { return this.#cite(f, this.#nomsDe(g)) + this.#cite(g, this.#nomsDe(f)) >= PROCHES; }

  /** La question complète écrite par le modèle, refusée au moindre ajout ou oubli. */
  #verifieComplet(complet, message, tours, m) {
    const c = nettoie(complet).t;
    if (!c) return null;
    const n = this.noms(c);
    const permis = [m, ...tours.flatMap((x) => [x.noms, x.vus])];
    const dans = (cle, x) => permis.some((p) => [p[cle]].flat().includes(x));
    if (n.fiches.some((f) => !dans('fiches', f)) || n.molecules.some((x) => !dans('molecules', x)) || (n.autre && !dans('autre', n.autre))) return null;
    if (m.fiches.some((f) => !n.fiches.includes(f)) || m.molecules.some((x) => !n.molecules.includes(x)) || (m.autre && m.autre !== n.autre)) return null;
    const chiffres = (x) => nettoie(x).t.match(/\d+(?:[.,]\d+)?/g) ?? [];
    const ecrits = new Set([message, ...tours.map((x) => `${x.sujet} ${x.patient ?? ''}`)].flatMap(chiffres));
    const rendus = chiffres(c);
    return rendus.every((x) => ecrits.has(x)) && chiffres(message).every((x) => rendus.includes(x)) ? c : null;
  }

  /** Sans modèle : le message, plus la dernière maladie et le dernier médicament dont on a parlé. */
  #compose(message, m, tours, patient) {
    // Ce que la personne a écrit d'abord, ce que le site a affiché ensuite.
    const dernier = (cle, garde = (l) => l) => ['noms', 'vus'].map((ou) => [...tours].reverse().map((x) => garde([x[ou][cle]].flat().filter(Boolean))).find((x) => x.length)).find(Boolean) ?? [];
    const ajouts = [];
    // La maladie d'abord : une fiche de traitement ne remplace pas le problème de départ.
    const maladie = (l) => l.filter((f) => !this.fiches[f].traitement);
    const fiches = maladie(m.fiches).length || (m.maladies.length && !m.fiches.length) ? [] : [...dernier('fiches', maladie), ...(m.fiches.length ? [] : dernier('fiches'))].slice(0, 1);
    if (!m.molecules.length && !m.autre) {
      const d = tours.at(-1), l = d.noms.molecules.length || d.noms.autre ? d.noms : d.vus;
      ajouts.push(...(l.molecules.length ? l.molecules : l.autre ? [l.autre] : tours.at(-1).voie === 'dose' ? dernier('molecules') : []));
    }
    ajouts.push(...fiches.map((f) => this.fiches[f].nom));
    if (!ajouts.length && !m.maladies.length && !m.molecules.length && !m.autre) return accroche(patient || tours.at(-1).sujet, message);
    const debut = message.replace(/[\s.?!,]+$/, '').replace(/^et\s+/i, '').replace(/^./u, (c) => c.toUpperCase());
    return [debut, ...ajouts, ...faitsOublies(message, tours)].join(', ');
  }

  /**
   * Tout ce que les règles savent dire de la question, sans modèle.
   * @param {{ cible?: string[], fond?: string[], seul?: boolean, demande?: string }} lien ce que la discussion a appris (voir relie) ; demande : le dernier message, tel quel
   */
  analyse(texte, { cible, fond: avant = [], seul = false, demande } = {}) {
    const { t: lu, corrections } = this.ecriture.lit(texte);
    const t = nu(lu);
    const j = jetons(lu);
    const maladies = this.reperage.maladiesDe(j);
    let molecules = this.reperage.moleculesDe(j);
    // Le terrain (« sous méthotrexate pour psoriasis ») ne compte pas quand une autre maladie est nommée.
    const estMaladie = (f) => !this.fiches[f].traitement;
    const enQuestion = cible ?? this.reperage.maladiesDe(jetons(sansTerrain(t))).fiches.filter(estMaladie);
    const fond = enQuestion.length ? [...new Set([...avant, ...maladies.fiches.filter((f) => estMaladie(f) && !enQuestion.includes(f))])] : [];
    maladies.fiches = maladies.fiches.filter((f) => !fond.includes(f));
    const veutDose = demandeDose(t) || (PEUT_ETRE_DOSE.test(t) && !AUTRE_QUE_DOSE.test(t));
    // « metho prévention grossesse » : ni dose ni maladie, la réponse est dans la fiche du médicament, même nommé par une abréviation.
    if (!veutDose && (AUTRE_QUE_DOSE.test(t) || /encein|grossess|allait/.test(t))) {
      const siennes = molecules.flatMap((x) => this.reperage.maladies.get(jetons(x)) ?? []).filter((f) => this.fiches[f]?.traitement);
      maladies.fiches = [...new Set([...maladies.fiches, ...siennes])];
    }
    const lignes = lignesPour(this.doses, molecules, maladies.fiches, t);
    if (seul && !lignes.length) molecules = [];
    const autre = molecules.length || seul ? null : this.reperage.autreMedicament(j);
    const cas = CAS.test(t);
    const signes = signesLus(lu);
    const lesion = LESION.test(t) || signes.some((x) => DE_LA_PEAU.has(x.id));
    const cherche = CHERCHE_DIAGNOSTIC.test(t);
    const inconnue = maladies.noms.length && !maladies.fiches.length ? maladies.noms[0] : null;
    return { lu, corrections, t, maladies, molecules, autre, lignes, cas, lesion, cherche, veutDose, inconnue, signes, fond, enQuestion, demande: nu(demande ?? sansTerrain(t)).replace(POLITESSE, ' ') };
  }

  /** Voie choisie par les règles seules : sert de repli, et de garde-fou pour les doses. */
  voieParRegles(a, liste, score, texte) {
    const { t, maladies, molecules, autre, lignes, cas, lesion, cherche, veutDose, inconnue } = a;
    const casSansReponse = cas && lesion;
    if (a.dose !== false && molecules.length && lignes.length && !cherche && (veutDose || maladies.fiches.length || !lesion)) {
      const grossesseSansLigne = /encein|grossess|allait/.test(t) && lignes[0].accord < 2;
      if (veutDose || (!grossesseSansLigne && !AUTRE_QUE_DOSE.test(t))) return { voie: 'dose' };
    }
    const passages = liste.filter((i) => i < this.nbPassages);
    if (autre && !cherche && (!casSansReponse || veutDose)) {
      const racine = nu(autre.molecule).slice(0, 7);
      const citent = passages.filter((i) => nu(`${this.documents[i].h3} ${this.documents[i].texte}`).includes(racine));
      return citent.length ? { voie: 'fiche', passages: citent } : { voie: 'rien' };
    }
    const situation = situationsPossibles(t, present).find((s) => !maladies.fiches.length || maladies.fiches.includes(s.fiche));
    if ((cas || cherche) && situation) return { voie: 'situation', situation };
    if (maladies.fiches.length && !(casSansReponse && cherche)) return { voie: 'fiche', passages };
    if ((cas || cherche) && lesion) return { voie: 'contexte' };
    if (inconnue) return { voie: 'contexte' };
    if (lesion && /,/.test(t)) return situation ? { voie: 'situation', situation } : { voie: 'contexte' };
    const couverture = passages.length ? this.motsCles.couverture(texte, passages[0]) : 0;
    if (couverture >= 0.6) return { voie: 'fiche', passages };
    if (lesion && t.split(' ').length > 2) return situation ? { voie: 'situation', situation } : { voie: 'contexte' };
    return couverture >= 0.45 ? { voie: 'fiche', passages, faible: true } : { voie: 'rien' };
  }

  /** Les candidats montrés au modèle : 15 au plus, puis les situations cliniques. */
  extraits(a, scoreMots, sens) {
    const score = fusionne(scoreMots, sens);
    const verrou = a.molecules.length ? a.lignes.map((x) => this.nbPassages + x.ligne.i) : a.autre ? [] : null;
    return { score, liste: this.#liste(a, score, a.maladies.fiches, verrou) };
  }

  /**
   * Avec un terrain, la maladie en question garde dix places sur quinze : cinq pour ce qui est demandé (« traitement de la gale »),
   * cinq pour la question entière (rein, immunodépression). Le médicament déjà pris a le reste.
   */
  #liste(a, score, fiches, verrou) {
    const tous = candidats(this.documents, score, { fiches, verrou });
    if (!a.fond.length) return tous;
    const duSujet = (note, n) => candidats(this.documents, note, { fiches: a.enQuestion, verrou }, NB_CANDIDATS).filter((i) => a.enQuestion.includes(this.documents[i].fiche)).slice(0, n);
    const demande = duSujet(this.motsCles.scores(a.demande), 5);
    return [...new Set([...demande, ...duSujet(score, 10).filter((i) => !demande.includes(i)).slice(0, 5), ...tous])].slice(0, NB_CANDIDATS);
  }

  async #parSens(texte) { try { return await this.sens.scores(texte); } catch { return null; } }

  async #pseudonymise(texte) {
    try {
      const r = await this.sens.pseudo(texte);
      return r.actif ? appliquePseudo(texte, r.entites) : { t: texte, ote: [] };
    } catch { return { t: texte, ote: [] }; }
  }

  /**
   * @param {{ question: string, fil?: import('./fil.mjs').Tour[], ecartees?: { n: string, s: string[] }[], nouveau?: boolean, lie?: boolean }} m
   *   nouveau : la question est déjà complète, ne pas la relier ; lie : c'est le même problème, dit par la personne
   * @param {{ avecModele?: boolean, dit?: (phrase: string) => void }} o avecModele : false quand le plafond du jour est atteint ; dit : reçoit la première phrase, avant la recherche
   */
  async repond({ question, fil = [], ecartees = [], nouveau = false, lie = false }, { avecModele = true, dit = () => {} } = {}) {
    const propre = nettoie(question);
    let message = propre.t;
    // « embolie pulmonaire », tapé en réponse à « EP, dans quel sens ? », complète la question d'avant.
    if (fil.at(-1)?.voie === 'precision' && !nouveau) {
      const attendu = this.ecriture.aPreciser(fil.at(-1).sujet);
      const sensDit = attendu?.sens.find((x) => nu(message).includes(nu(x).split(' (')[0]));
      if (sensDit) { message = remplace(fil.at(-1).sujet, attendu.ecrit, sensDit); fil = fil.slice(0, -1); }
    }
    const suite = fil.length > 0 && !nouveau;
    const base = { suite: false, propre: propre.t, ote: propre.ote, doute: propre.doute, sujet: message, patient: '', titre: '', montre: '', rappel: rappelDuFil(fil, ecartees) };
    const grave = (u, source) => {
      const patient = suite && patientDe(fil) && !repartDeZero(message, patientDe(fil)) ? accroche(patientDe(fil), message) : nouveau && patientDe(fil) ? patientDe(fil) : message;
      // L'alerte dit à quoi elle est reliée : sans cela, « hypotension » semblait ouvrir une autre discussion (Thomas, 29/12/2026).
      const avant = suite ? dejaDit(message, fil) : '';
      return { ...base, rappel: null, voie: 'urgence', patient, sujet: avant && patient === message ? accroche(avant, message) : patient, avant, titre: this.#titre(null, null, patient), montre: `Alerte : ${u.nom}`, ...this.#urgence(u, source, patient) };
    };

    const modele = avecModele && this.modele.pret;
    // 1. Urgences, par règles : le navigateur a déjà affiché l'alerte. Le message seul, puis avec le patient déjà décrit.
    const regle = alerteDuFil(message, nouveau ? [] : fil, ecartees, (x) => this.ecriture.lit(x).t);
    if (regle?.type === 'detresse') return { ...base, voie: 'detresse' };
    if (regle) {
      const alerte = grave(regle, 'regles');
      return { ...alerte, pistes: modele ? await this.#sousAlerte(alerte.patient) : null };
    }

    // 2. Second nettoyage. Un sigle à plusieurs sens se demande avant tout le reste.
    const pseudo = await this.#pseudonymise(message);
    message = pseudo.t;
    base.sujet = message;
    base.ote = [...new Set([...base.ote, ...pseudo.ote])];
    const precision = this.ecriture.aPreciser(message);
    // Le sens le plus grave d'abord : chez un patient, « EP » peut être une embolie pulmonaire.
    const pire = precision && precision.sens.map((x) => lireUrgence(remplace(suite && patientDe(fil) ? accroche(patientDe(fil), message) : message, precision.ecrit, x), ecartees)).find((u) => u?.type === 'urgence');

    // 3. Seconde lecture des urgences, en parallèle : le message, avec le patient ou le sujet de la discussion.
    const deja = suite ? [...ecartees, ...fil.map((x) => x.alerte).filter(Boolean)] : ecartees;
    const aRelire = sansDoute(nettoie(suite && !repartDeZero(message, patientDe(fil)) ? accroche(patientDe(fil) || fil.at(-1).sujet, message) : message));
    const relecture = modele ? relitUrgence(this.modele, aRelire, deja, this.options).then((r) => ({ lue: true, r }), () => ({ lue: false, r: null })) : Promise.resolve({ lue: false, r: null });
    const nommee = (u) => this.#nommee(u, sansDoute(nettoie(message)));
    if (precision) {
      // On ne cherche pas avant de savoir de quoi on parle, mais la seconde lecture des urgences passe d'abord.
      const lecture = await relecture;
      if (lecture.r) return grave(nommee(lecture.r), 'modele');
      return { ...base, patient: suite ? patientDe(fil) : '', corrections: [], voie: 'precision', precision: { ...precision, urgence: pire?.nom ?? null } };
    }

    // 4. Haiku en tête (idée de Thomas, 29/12/2026) : que veut la personne, et parle-t-elle du même problème ? Sa phrase s'affiche tout de suite.
    const lu = this.ecriture.lit(message);
    const tete = modele
      ? aiguille(this.modele, sansDoute(nettoie(message)), suite ? fil.map((x) => ({ dit: sansDoute(nettoie(x.sujet)), montre: x.montre })) : [], this.options)
        .then((x) => { const vu = { ...x, phrase: this.#phrase(x, message, suite ? fil : []) }; if (vu.phrase) dit(vu.phrase); return vu; }, () => null)
      : Promise.resolve(null);
    // « Merci », « bonjour », une autre spécialité : une phrase suffit. Un signe, une maladie ou un médicament reconnus par les règles l'interdisent.
    const horsSujet = async (dit) => {
      const poli = nu(message).trim();
      const vu = dit ?? (POLI.test(poli) ? { hors: true, phrase: /bonjour|bonsoir|salut|coucou/.test(poli) ? 'Bonjour, pose-moi ta question de dermatologie.' : 'Avec plaisir.' } : null);
      const m = this.noms(message);
      if (!vu?.hors || m.maladies.length || m.molecules.length || m.autre || LESION.test(nu(lu.t)) || signesLus(message).length) return null;
      const lecture = await relecture;
      if (lecture.r) return null;
      return { ...base, voie: 'echange', phrase: vu.phrase || 'Je ne couvre que la dermatologie : pose-moi une question sur la peau.', corrections: [], ...(suite ? { sujet: fil.at(-1).sujet, patient: patientDe(fil), montre: fil.at(-1).montre ?? '' } : { sujet: '' }) };
    };
    // Une discussion, un seul problème : le message est relié à ce qui a été dit, ou part dans une autre discussion.
    let texte = message;
    let doseDite;
    let sujetDit = {};
    let sansSigne = false;
    if (suite) {
      const vu = await tete;
      const bref = await horsSujet(vu);
      if (bref) return bref;
      const lien = await this.relie(message, fil, lie, vu);
      if (lien.lien === 'autre') {
        const lecture = await relecture;
        // Les signes écartés l'ont été pour l'autre patient : on relit sans eux.
        const seul = alerteDuFil(message, [], [], (x) => this.ecriture.lit(x).t);
        if (seul?.type === 'urgence') return { ...grave(seul, 'regles'), sujet: message, patient: message };
        // La nouvelle discussion relira ce message ; en attendant, le doute du modèle reste affiché.
        return { ...base, rappel: null, voie: 'autre', ...(lecture.r ? { vigilance: this.#urgence(nommee(lecture.r), 'modele').urgence } : {}) };
      }
      texte = lien.sujet;
      doseDite = lien.dose;
      sujetDit = { cible: lien.cible, fond: lien.fond, seul: lien.seul, ...(seSuffit(nu(lu.t)) && { demande: lu.t }) };
      Object.assign(base, { suite: true, sujet: texte, patient: lien.patient });
      // « Quel antiviral ? » n'apporte aucun signe : une alerte du modèle ne ferait que répéter ce qui a déjà été lu.
      sansSigne = lien.lien === 'question' && !signesLus(message).length && !LESION.test(nu(message));
    }
    const a = { ...this.analyse(texte, sujetDit), dose: doseDite };
    // « 39 » : fièvre. On montre comment un chiffre a été compris.
    base.corrections = [...lu.corrections, ...signesLus(message).filter((x) => x.chiffre).map((x) => ({ ecrit: x.ecrit, lu: x.nom }))];
    const sansNom = !a.maladies.fiches.length && !a.inconnue;
    if (nouveau && patientDe(fil)) base.patient = patientDe(fil);
    const dehors = sansDoute(nettoie(texte)); // ce qui part vers le modèle
    const requete = `${a.lu} ${a.molecules.join(' ')} ${a.autre?.molecule ?? ''} ${enClair(a)}`.trim();
    // Demandée d'avance pour ne pas faire attendre, utilisée seulement si le premier choix hésite.
    const reecriture = modele ? reecrit(this.modele, dehors, this.options).catch(() => null) : null;
    const sens = await this.#parSens(`${sansDoute(nettoie(a.lu))} ${enClair(a)}`.trim()); // lieux et métiers masqués : le service peut être hors du site
    const { score, liste } = this.extraits(a, this.motsCles.scores(requete), sens);
    const montres = this.#montres(liste);
    const choix = modele ? this.#choisit(dehors, montres) : null;
    // Demandées d'avance pour un patient décrit sans diagnostic, pour ne pas faire attendre.
    const vu = await tete; // la recherche et le choix sont déjà partis
    const lesionSansNom = a.lesion && sansNom && !a.molecules.length && !a.autre;
    // « Plaques aux plis des coudes chez un bébé, quel traitement ? » : des lésions sans nom ET une demande précise. L'aiguilleur peut cocher les deux.
    // Les règles ouvraient le traitement d'une autre maladie (pityriasis rosé, essai de Thomas du 28/12/2026) ; elles ne servent plus que s'il se tait.
    const parRegles = { decrit: (a.cas || a.lesion) && sansNom && !estQuestion(a.t), soigner: lesionSansNom && SOIGNER.test(a.t), diag: lesionSansNom && a.cherche };
    const tranche = typeof vu?.diagnostic === 'boolean';
    const cherche = tranche ? vu.diagnostic && sansNom : parRegles.decrit || parRegles.soigner || parRegles.diag;
    const aSoigner = tranche ? cherche && vu.precis === 'traitement' : parRegles.soigner;
    // Ce patient reste celui de la discussion, même s'il a été décrit dans une question.
    if (!suite && !base.patient) {
      const enClairPatient = (a.cas ? a.lesion || !a.maladies.fiches.length : a.lesion && !a.maladies.fiches.length) && !estQuestion(a.t);
      if (tranche ? cherche && (a.cas || a.lesion) : enClairPatient) base.patient = estQuestion(a.t) ? sansDemande(texte) : texte;
      else if (enClairPatient) base.patient = texte;
      else if (!tranche && lesionSansNom && (a.cas || a.cherche || aSoigner)) base.patient = sansDemande(texte);
    }
    const pistes = modele && cherche ? this.#demandePistes(dehors) : null;
    const [lecture, choisi] = await Promise.all([relecture, choix]);
    // Premier message : deux lectures doivent être d'accord pour dire « hors sujet » (« transpiration la nuit » a une fiche).
    if (!suite && (!choisi || choisi.genre === 'hors')) { const bref = await horsSujet(vu); if (bref) return bref; }

    const traces = { recherche: sens ? 'sens' : 'mots', choix: choisi ? 'modele' : 'regles', urgences: lecture.lue ? 'deux' : 'une' };
    // Un patient décrit : l'alerte du modèle passe avant tout. Une question (« aciclovir IV, femme enceinte, zona ») garde sa réponse, avec l'alerte au-dessus.
    const doute = lecture.r && !sansSigne ? nommee(lecture.r) : null;
    // Un patient décrit : le modèle nomme des maladies, le site ouvre ses fiches (idée de Thomas, 28/12/2026).
    const patientDecrit = cherche || (choisi?.genre === 'cas' && !a.inconnue);
    const aComparer = async () => {
      if (!modele || !patientDecrit) return null;
      const nommees = await (pistes ?? this.#demandePistes(dehors));
      // De mémoire d'abord, puis avec les fiches sous les yeux (Thomas, 28/12/2026).
      const p = nommees && this.#pistes(await this.#relitFiches(nommees, dehors, `${a.lu} ${(await reecriture)?.recherche ?? ''}`) ?? nommees);
      return p?.fiches.length ? p : null;
    };
    // L'alerte reste entière et en premier ; elle ne cache plus les fiches. Deux ou trois mots (« marbrures ») ne décrivent pas un patient.
    const alerte = async () => ({ ...grave(doute, 'modele'), traces, pistes: a.t.split(' ').length > 3 ? await aComparer() : null });
    if (doute && choisi?.genre !== 'question') return alerte();

    const r = this.voieParRegles(a, liste, score, `${a.lu} ${enClair(a)}`.trim());
    let finale = choisi ? this.#fusionneChoix(a, r, choisi, montres, liste) : this.#sansModele(a, r);
    // Haiku hésite : il a réécrit la question en termes médicaux, on repart du début une fois, pas plus.
    if (choisi && r.voie !== 'dose' && (!choisi.sur || !choisi.choix.length || choisi.genre === 'cas') && !(choisi.genre === 'hors' && choisi.sur)) {
      const seconde = await this.#secondTour(a, r, score, dehors, await reecriture);
      // Un patient décrit le reste : le second tour ne compte que s'il ouvre une fiche, sans maladie apportée par la réécriture.
      const cas = choisi.genre === 'cas';
      const garde = seconde && (cas ? seconde.finale.voie === 'fiche' && !seconde.nommees : seconde.finale.voie === 'fiche' || !['fiche', 'situation'].includes(finale.voie));
      if (garde) { finale = seconde.finale; traces.relance = true; if (finale.voie === 'fiche') base.reformule = seconde.recherche; }
    }
    // « Conduite à tenir ? » après une alerte sans cause certaine : on propose les fiches de l'alerte, au bon passage.
    const proposees = base.rappel?.f?.filter((f) => this.fiches[f]) ?? [];
    if (suite && proposees.length > 1 && (finale.incertain || ['rien', 'contexte'].includes(finale.voie)) && estQuestion(nu(message))) {
      const agir = /conduite|\bcat\b|faire|traite|prise en charge/.test(nu(message)) ? /conduite|traitement|prise en charge/ : null;
      const meilleur = (f) => {
        const de = this.documents.slice(0, this.nbPassages).map((d, i) => i).filter((i) => this.documents[i].fiche === f);
        return de.find((i) => agir?.test(nu(this.documents[i].h2))) ?? de.sort((x, y) => score[y] - score[x])[0];
      };
      finale = { voie: 'selon', passages: proposees.map((f) => this.passage(this.documents[meilleur(f)])) };
    }
    // Le modèle hésite sur des lésions sans nom : plutôt les fiches des maladies possibles, ouvertes au traitement, qu'un passage pris au hasard.
    // Une demande d'une autre sorte (bilan, contagion) qui a trouvé son passage le garde ; les fiches à comparer viennent en dessous.
    if (tranche && cherche && finale.voie === 'fiche' && !finale.incertain && ['autre', 'maladie'].includes(vu.precis)) {
      const p = await aComparer();
      if (p) finale = { ...finale, pistes: p };
    } else if (cherche && ((finale.voie === 'fiche' && (finale.incertain || tranche)) || (aSoigner && !doute && ['contexte', 'rien'].includes(finale.voie)))) {
      const p = await aComparer();
      // Le passage qu'il avait choisi dans une de ces fiches est plus précis que l'introduction du traitement : on le garde.
      const choisie = (f) => finale.passages?.find((x) => x.fiche === f) ?? (aSoigner ? this.#soin(f) : {});
      if (p) finale = { voie: 'pistes', pistes: { ...p, soin: aSoigner, fiches: p.fiches.map((x) => ({ ...x, ...choisie(x.fiche) })) } };
    }
    if (doute && !['fiche', 'dose', 'selon', 'pistes'].includes(finale.voie)) return alerte();
    if (['contexte', 'situation', 'rien'].includes(finale.voie)) {
      const p = await aComparer();
      if (p) finale = { ...finale, voie: finale.voie === 'situation' ? 'situation' : 'pistes', pistes: p };
    }
    return { ...base, phrase: vu?.phrase ?? '', traces, ...finale, ...this.#contexte(a, finale), titre: this.#titre(a, finale, base.patient), montre: this.#montre(finale), ...(doute ? { vigilance: this.#urgence(doute, 'modele').urgence } : {}) };
  }

  /** Les fiches à comparer sous une alerte des règles. L'alerte n'attend pas : elle est déjà à l'écran. Rien après huit secondes. */
  async #sousAlerte(patient) {
    const a = this.analyse(patient);
    if (a.t.split(' ').length <= 3 || !(a.cas || a.lesion) || a.maladies.noms.length || a.inconnue || estQuestion(a.t)) return null;
    const cherche = async () => {
      const dehors = sansDoute(nettoie((await this.#pseudonymise(patient)).t));
      const [nommees, ecrit] = await Promise.all([this.#demandePistes(dehors), reecrit(this.modele, dehors, this.options).catch(() => null)]);
      if (!nommees) return null;
      const p = this.#pistes(await this.#relitFiches(nommees, dehors, `${a.lu} ${ecrit?.recherche ?? ''}`) ?? nommees);
      return p.fiches.length ? p : null;
    };
    let minuteur;
    const tard = new Promise((fini) => { minuteur = setTimeout(() => fini(null), 8000); });
    return Promise.race([cherche().catch(() => null), tard]).finally(() => clearTimeout(minuteur));
  }

  /** Pour un patient décrit : le modèle nomme des maladies et donne le numéro de leur fiche. */
  #demandePistes(dehors) {
    this.maladies ??= Object.keys(this.fiches).filter((f) => !this.fiches[f].traitement).sort();
    return proposePistes(this.modele, dehors, this.maladies.map((f) => this.fiches[f].nom), this.options).catch(() => null);
  }

  /** Ce que chaque fiche dit de la maladie elle-même : aspect, siège, terrain, diagnostic. Construit au premier patient décrit. */
  #clinique() {
    if (this.cliniques) return this.cliniques;
    const passages = new Map(this.maladies.map((f) => [f, []]));
    for (const d of this.documents.slice(0, this.nbPassages)) {
      const titre = nu(`${d.h2} ${d.h3 ?? ''}`);
      if (/clinique|diagnos|essentiel|forme|signe|definition|terrain/.test(titre) && !/differentiel/.test(titre)) passages.get(d.fiche)?.push(d);
    }
    const index = new MotsCles(this.maladies.map((f) => ({ titre: this.fiches[f].nom, texte: passages.get(f).map((d) => `${d.h3 ?? ''} ${d.texte}`).join(' ') })));
    return (this.cliniques = { passages, index });
  }

  /** L'endroit d'un texte, long de n mots, qui contient le plus de mots cherchés. */
  #fenetre(texte, poids, n) {
    const m = texte.split(' ');
    const vus = m.map((x) => mots(x).filter((y) => poids.has(y)));
    let place = 0;
    let mieux = 0;
    for (let i = 0; i < m.length; i++) {
      if (!vus[i].length) continue;
      const total = [...new Set(vus.slice(i, i + n - 5).flat())].reduce((t, x) => t + poids.get(x), 0);
      if (total > mieux) { mieux = total; place = i; }
    }
    const de = m.length <= n ? 0 : Math.max(0, Math.min(place - 5, m.length - n));
    return { texte: `${de ? '… ' : ''}${m.slice(de, de + n).join(' ')}`, note: mieux };
  }

  /** Le début du tableau clinique, puis les deux endroits de la fiche qui ressemblent le plus au patient. */
  #carte(f, poids) {
    const { passages } = this.#clinique();
    const de = passages.get(f);
    const tete = de.find((d) => !d.h3 && /^clinique/.test(nu(d.h2))) ?? de.find((d) => !/essentiel/.test(nu(d.h2))) ?? de[0];
    if (!tete) return '';
    const autres = de.filter((d) => d !== tete).map((d) => ({ d, ...this.#fenetre(d.texte, poids, 32) })).filter((x) => x.note > 0).sort((x, y) => y.note - x.note).slice(0, 2);
    return [this.#fenetre(tete.texte, poids, 45).texte, ...autres.map((x) => `${x.d.h3 || x.d.h2} : ${x.texte}`)].join(' | ');
  }

  /**
   * Le modèle relit les fiches qu'il a nommées, plus celles que la recherche a trouvées, et les reclasse.
   * La lecture classe et ajoute, elle ne retire rien (Thomas, 28/12/2026 : une kératose séborrhéique gratte souvent, il faut la laisser).
   * Avant cette règle, elle ôtait une idée de départ à 31 patients sur 115, dont de vrais diagnostics différentiels.
   * @param {string} requete la description, avec sa version en termes médicaux si elle existe
   */
  async #relitFiches({ pistes, grave }, dehors, requete) {
    if (!pistes.length) return null; // aucun signe décrit : la recherche seule proposerait n'importe quoi
    const { index } = this.#clinique();
    const score = index.scores(requete);
    const trouvees = [...score.keys()].filter((i) => score[i] > 0).sort((x, y) => score[y] - score[x]).slice(0, TROUVEES);
    const ordre = [...new Set([...pistes.map((p) => p.fiche).filter((i) => i >= 0), ...trouvees])];
    if (ordre.length < 2) return null;
    const poids = new Map(mots(requete).map((x) => [x, index.poids(x)]));
    const r = await relitPistes(this.modele, dehors, ordre.map((i) => ({ nom: this.fiches[this.maladies[i]].nom, texte: this.#carte(this.maladies[i], poids) })), this.options).catch(() => null);
    if (!r?.fiches.length) return null;
    const nom = (i) => pistes.find((p) => p.fiche === i)?.nom ?? '';
    const lues = r.fiches.map((k) => ({ nom: nom(ordre[k]), fiche: ordre[k] }));
    const aGarder = [r.grave >= 0 ? ordre[r.grave] : -1, ...pistes.map((p) => p.fiche)].filter((i, k, t) => i >= 0 && t.indexOf(i) === k && !lues.some((p) => p.fiche === i)).map((i) => ({ nom: nom(i), fiche: i }));
    const toutes = [...lues, ...aGarder, ...pistes.filter((p) => p.fiche < 0)];
    const danger = r.grave >= 0 ? ordre[r.grave] : pistes[grave]?.fiche ?? -1;
    return { pistes: toutes, grave: danger < 0 ? -1 : toutes.findIndex((p) => p.fiche === danger) };
  }

  /**
   * Les fiches à ouvrir, là où elles décrivent la maladie. Une maladie sans fiche est dite, pas cachée : elle peut être la bonne.
   * Sans modèle, pas de pistes : par mots-clés seuls, la bonne fiche n'est dans les trois premières que 4 fois sur 19.
   */
  #pistes({ pistes, grave }) {
    const fiches = [];
    const sansFiche = [];
    pistes.forEach(({ nom, fiche }, i) => {
      const f = this.maladies[fiche];
      if (!f) { sansFiche.push(nom); return; }
      const deja = fiches.find((x) => x.fiche === f);
      if (deja) { deja.grave ||= i === grave; return; }
      // « Toxidermies (syndrome de Lyell) » : le nom précis, si le titre de la fiche ne le dit pas.
      const titre = jetons(this.fiches[f].nom);
      const precis = nom && !jetons(nom).split(' ').every((m) => titre.includes(m.replace(/s$/, ''))) && !this.noms(nom).maladies.some((x) => titre.includes(jetons(x))) ? nom : '';
      fiches.push({ ...this.#tableau(f), precis, grave: i === grave });
    });
    return { fiches, sansFiche };
  }

  /** Le tableau clinique d'une maladie, pour le comparer au patient ; à défaut, le résumé de la fiche. */
  #tableau(f) {
    const chapeaux = this.documents.slice(0, this.nbPassages).filter((d) => d.fiche === f && !d.h3);
    const d = [/^clinique$/, /^clinique|^presentation|^reconnaitre/, /^diagnostic(?! diff)/].map((r) => chapeaux.find((x) => r.test(nu(x.h2)))).find(Boolean);
    return d ? this.passage(d) : this.passageDe(f, "L'essentiel");
  }

  /** La première phrase, refusée si elle nomme une maladie, un médicament ou un chiffre que personne n'a écrit. */
  #phrase({ phrase, hors }, message, fil) {
    if (!phrase) return '';
    const n = this.noms(phrase);
    const dits = hors ? [] : [this.noms(message), ...fil.flatMap((x) => [this.noms(x.sujet), this.noms(x.montre ?? '')])];
    const connu = (cle, x) => dits.some((d) => [d[cle]].flat().includes(x));
    if (n.fiches.some((f) => !connu('fiches', f)) || n.molecules.some((x) => !connu('molecules', x)) || (n.autre && !connu('autre', n.autre))) return '';
    const avant = [message, ...fil.map((x) => `${x.sujet} ${x.patient ?? ''}`)].flatMap((x) => `${x} ${nettoie(x).t}`.match(/\d+/g) ?? []);
    return (phrase.match(/\d+/g) ?? []).every((x) => avant.includes(x)) ? phrase : '';
  }

  /** L'introduction du traitement dans la fiche ; rien si elle n'a pas cette partie. */
  #soin(f) {
    const de = this.documents.slice(0, this.nbPassages).filter((d) => d.fiche === f && SECTION_SOIN.test(nu(d.h2)));
    const d = de.find((x) => !x.h3) ?? de[0];
    return d ? this.passage(d) : {};
  }

  /** De quoi parle la discussion, en quelques mots. */
  #titre(a, finale, patient) {
    if (patient) return `Patient : ${premiersMots(patient, 7)}`;
    const fiche = a?.maladies.fiches.find((f) => !this.fiches[f].traitement) ?? a?.maladies.fiches[0];
    return fiche ? this.fiches[fiche].nom : a?.molecules[0] ?? a?.autre?.molecule ?? (finale?.voie === 'fiche' && !finale.incertain ? finale.passages[0].nom : '');
  }

  /** Ce que la personne a sous les yeux : sert à comprendre « et chez l'enfant ? ». Une réponse incertaine ne compte pas. */
  #montre(f) {
    if (f.voie === 'dose' && f.dose.lignes.length) return `Dose : ${f.dose.lignes[0].molecule}, ${f.dose.lignes[0].maladie}`;
    if (f.voie === 'fiche' && !f.incertain) return `Fiche ${f.passages[0].nom} > ${f.passages[0].h2}${f.passages[0].h3 ? ` > ${f.passages[0].h3}` : ''}`;
    if (f.voie === 'pistes') return `Fiches à comparer : ${f.pistes.fiches.map((p) => p.nom).join(', ')}`;
    return f.voie === 'situation' ? `Situation : ${f.situation.nom}` : '';
  }

  #montres(liste) { return [...liste.map((i) => this.documents[i]), ...SITUATIONS.map((s) => ({ type: 'situation', situation: s }))]; }

  /**
   * @param {string} requete au second tour seulement : les mots cherchés, qui guident l'extrait montré au modèle.
   *   Au premier tour, cet extrait rendait les résumés plus attirants que le passage précis (28/12/2026 : 85 bons passages en premier sur 120, contre 87).
   */
  #choisit(dehors, montres, requete = '') {
    return choisit(this.modele, dehors, montres.map((d) => (d.type === 'situation' ? { etiquette: 'Situation clinique', texte: d.situation.nom } : { etiquette: this.etiquette(d), texte: this.#extrait(d.texte, RESUME.test(nu(d.h2 ?? '')) || RESUME.test(nu(d.h3 ?? '')) ? '' : requete) })), this.options).catch(() => null);
  }

  /**
   * Le début du passage, puis, s'il est plus loin, l'endroit qui parle de la question.
   * « Méthotrexate > Chez la femme » : la contraception vient au 57e mot, le modèle ne la voyait pas.
   */
  #extrait(texte, requete) {
    const m = texte.split(' ');
    if (m.length <= DEBUT) return texte;
    const debut = m.slice(0, DEBUT).join(' ');
    if (!requete) return debut;
    const vus = new Set(mots(debut));
    const poids = new Map(mots(requete).filter((x) => !vus.has(x)).map((x) => [x, this.motsCles.poids(x)]));
    const suite = m.slice(DEBUT).map((x) => mots(x).filter((y) => poids.has(y)));
    let place = -1;
    let mieux = RARE; // un mot courant (« patient ») ne vaut pas un second extrait
    for (let i = 0; i < suite.length; i++) {
      if (!suite[i].length) continue;
      const total = [...new Set(suite.slice(i, i + FENETRE - AVANT).flat())].reduce((t, x) => t + poids.get(x), 0);
      if (total > mieux) { mieux = total; place = i; }
    }
    if (place < 0) return debut;
    const de = Math.max(0, place - AVANT);
    return `${debut} ${de ? '… ' : ''}${m.slice(DEBUT + de, DEBUT + de + FENETRE).join(' ')}`;
  }

  /**
   * Seconde recherche, avec la question réécrite en plus de celle de départ. Les médicaments restent ceux du message :
   * une réécriture ne peut ni ajouter une molécule, ni ouvrir une ligne de dose.
   */
  async #secondTour(a, r, score, dehors, ecrit) {
    if (!ecrit) return null;
    const t = nettoie(`${ecrit.recherche} ${ecrit.partie}`).t;
    const b = this.analyse(t);
    const autre = fusionne(this.motsCles.scores(b.lu), await this.#parSens(sansDoute(nettoie(b.lu))));
    const fiches = [...new Set([...a.maladies.fiches, ...b.maladies.fiches])].filter((f) => !a.fond.includes(f));
    const verrou = a.molecules.length ? a.lignes.map((x) => this.nbPassages + x.ligne.i) : [];
    const liste = this.#liste(a, score.map((x, i) => x + autre[i]), fiches, verrou);
    const montres = this.#montres(liste);
    const choisi = await this.#choisit(dehors, montres, b.lu);
    return choisi && { recherche: ecrit.recherche, nommees: b.maladies.fiches.some((f) => !a.maladies.fiches.includes(f)), finale: this.#fusionneChoix({ ...a, maladies: { ...a.maladies, fiches } }, r, choisi, montres, liste) };
  }

  /** Un ou deux mots, ou une constante seule (« TA7/4 ») : un signe ne suffit pas à nommer une cause, quoi qu'en dise le modèle. */
  #nommee(u, texte) {
    const t = nu(texte);
    const unSigne = t.split(' ').length <= 3 && !LESION.test(t) && !this.reperage.maladiesDe(jetons(texte)).noms.length;
    return unSigne ? { ...u, nom: 'Signe de gravité' } : { ...u, ...this.#ficheUrgence(u.nom) };
  }

  /** Une urgence nommée par le modèle ouvre une fiche seulement si son nom y mène. */
  #ficheUrgence(nom) { const f = this.reperage.maladiesDe(jetons(nom)).fiches[0]; return f ? { fiche: f } : {}; }

  #urgence({ nom, signes, fiche, repli }, source, patient = '') {
    const p = fiche && this.fiches[fiche] ? this.passageDe(fiche, repli?.[0] === fiche ? repli[1] : '') : repli ? this.passageDe(repli[0], repli[1]) : null;
    const causes = causesDeChoc(patient)?.map(({ si, vu, fiches }) => ({ si, vu, fiches: fiches.filter(([f]) => this.fiches[f]).map(([f, titre]) => this.passageDe(f, titre)) })).filter((c) => c.fiches.length) ?? null;
    return { urgence: { nom, signes, source, fiche: p, manquante: Boolean(fiche) && !p, causes } };
  }

  #lignesAffichees(a, premiere = null) {
    const bonnes = adaptees(a.lignes).map((x) => x.ligne);
    // Le modèle propose une ligne ; les règles vérifient âge, rein et grossesse. Si aucune ligne ne convient, on le dit.
    const devant = !bonnes.length ? [] : premiere && bonnes.includes(premiere) ? [premiere] : premiere ? [...new Set([...bonnes.slice(0, 3), premiere])] : bonnes.slice(0, 4);
    return { lignes: devant, autres: a.lignes.map((x) => x.ligne).filter((l) => !devant.includes(l)), aucune: !bonnes.length };
  }

  #sansModele(a, r) {
    if (r.voie === 'dose') return { voie: 'dose', dose: this.#lignesAffichees(a) };
    if (r.voie === 'fiche') return { voie: 'fiche', passages: r.passages.slice(0, 3).map((i) => this.passage(this.documents[i])), incertain: Boolean(r.faible) };
    if (r.voie === 'situation') return this.#situation(r.situation);
    return { voie: r.voie };
  }

  #situation(s) { return { voie: 'situation', situation: { nom: s.nom, passage: this.passageDe(s.fiche, s.section) } }; }

  #fusionneChoix(a, r, { genre, choix, sur }, montres, liste) {
    const elus = choix.map((i) => montres[i]);
    const [premier] = elus;
    const incertain = !sur;
    const passages = elus.filter((d) => d.type === 'passage').map((d) => this.passage(d));
    const ligne = elus.find((d) => d.type === 'dose')?.ligne;

    // Une question de dose sur un médicament du tableau montre toujours ses lignes, même si le modèle préfère un passage.
    if (r.voie === 'dose' && (genre !== 'cas' || a.veutDose)) return { voie: 'dose', dose: this.#lignesAffichees(a, ligne), passages };
    if (genre === 'cas') {
      const s = elus.find((d) => d.type === 'situation')?.situation ?? r.situation;
      return s ? this.#situation(s) : { voie: 'contexte' };
    }
    if (premier?.type === 'situation') return this.#situation(premier.situation);
    if (premier?.type === 'dose') return { voie: 'dose', dose: this.#lignesAffichees(a.lignes.length ? a : { lignes: lignesPour(this.doses, [premier.ligne.base], [premier.ligne.fiche], a.t) }, premier.ligne), passages, incertain };
    // Maladie connue mais sans fiche : le passage d'une fiche voisine est proposé, jamais présenté comme la réponse.
    if (a.inconnue) return { voie: 'contexte', passages };
    if (a.autre && incertain && !a.maladies.fiches.length) return { voie: 'rien', passages };
    if (passages.length) return { voie: 'fiche', passages, incertain };
    // La fiche existe, mais aucun passage ne répond nettement : on montre les plus proches en le disant.
    if (genre === 'question' && a.maladies.fiches.length) return { voie: 'fiche', passages: liste.filter((i) => i < this.nbPassages).slice(0, 3).map((i) => this.passage(this.documents[i])), incertain: true };
    return { voie: r.voie === 'contexte' ? 'contexte' : 'rien' };
  }

  #contexte(a, f) {
    const diag = (a.cas || a.lesion) && !a.maladies.fiches.length && f.voie !== 'dose';
    const extraits = [];
    for (const l of f.dose?.lignes?.slice(0, 2) ?? []) extraits.push(`${l.molecule}, ${l.maladie}, ${l.qui} : ${l.dose || l.note}`);
    if (f.passages?.length && f.voie === 'fiche') { const p = f.passages[0]; extraits.push(`Fiche ${p.nom}, ${p.h3 || p.h2} : ${p.extrait}`); }
    return {
      contexte: { cas: a.cas || diag, diag, ...lacunes(`${a.t} ${nu(enClair(a))}`, { cas: a.cas, diag }), extraits },
      // Jamais de texte libre ici : des noms tirés des listes du site.
      sansFiche: a.inconnue,
      horsTableau: a.autre,
      // Seulement si on demande une dose dans une maladie : « prévention de la grossesse » n'en demande pas.
      sansLigne: a.molecules.length && !a.lignes.length && a.dose !== false && (a.veutDose || !AUTRE_QUE_DOSE.test(a.t)) && a.maladies.fiches.some((f) => !this.fiches[f].traitement) ? a.molecules : [],
    };
  }
}
