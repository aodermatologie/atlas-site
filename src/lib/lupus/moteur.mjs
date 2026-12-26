// La chaîne de Lupus, côté serveur :
//   nettoyage → urgences (règles) → recherche (mots-clés + sens, verrou sur les médicaments) → 15 candidats
//   → le modèle choisit un numéro, et relit le message pour les urgences → le site affiche le texte exact.
// Sans modèle ou sans service de recherche, elle continue par règles et mots-clés.
import fs from 'node:fs';
import path from 'node:path';
import { CAS, LESION, lacunes, situationsPossibles, SITUATIONS } from './cas.mjs';
import { adaptees, estRelue, lignesPour } from './doses.mjs';
import { Ecriture, remplace } from './ecriture.mjs';
import { choisit, configModele, reecrit, relitUrgence } from './modele.mjs';
import { appliquePseudo, nettoie, nu, sansDoute } from './nettoyage.mjs';
import { candidats, fusionne, MotsCles } from './recherche.mjs';
import { jetons, Reperage } from './reperage.mjs';
import { Sens } from './sens.mjs';
import { SensApi } from './sensApi.mjs';
import { lireUrgence, present } from './urgences.mjs';

const DEMANDE_DOSE = /combien|poso|\bdos[ea]|\bmg\b|rythme|clairance|schema/;
// Moins net : « prise de sang avant de commencer l'isotrétinoïne » demande un bilan, pas une dose.
const PEUT_ETRE_DOSE = /mettre|prescri|adapt|je peux|debut|commenc|donner/;
const AUTRE_QUE_DOSE = /contre-?indic|effets? |tolerance|surveill|bilan|interaction|vaccin|prise de (?:sang|poids)|conjonctiv|alcool|mecanisme|efficac/;
const CHERCHE_DIAGNOSTIC = /\b(diagnostic|quoi evoquer|j'evoque|hypothes|pense a quoi|c'est quoi)\b/;
const PERSONNE = /\b(homme|femme|patiente?|fille|garcon|nourrisson|bebe|enfant)\b/;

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

  /** Un message court, sans maladie ni médicament, complète le message d'avant. */
  estSuite(message, avant) {
    if (!avant?.sujet) return false;
    const t = nu(message);
    const j = jetons(this.ecriture.lit(message).t);
    if (LESION.test(t) && PERSONNE.test(t)) return false; // un nouveau patient repart de zéro
    const maladie = this.reperage.maladiesDe(j).noms.length > 0;
    if (maladie || this.reperage.moleculesDe(j).length || this.reperage.autreMedicament(j)) {
      return !maladie && /^(et|mais|sinon|plutot)\b/.test(t) && avant.voie !== 'dose' && avant.voie !== 'fiche';
    }
    if (/^(et|mais|si|chez|pour|avec|sans|pas|oui|non|il|elle|son|sa|ses|aucun|depuis|apres)\b/.test(t)) return true;
    const nbMots = t.split(' ').length;
    if (['contexte', 'situation', 'urgence'].includes(avant.voie)) return nbMots < 4 || !/\?$|^(comment|quel|quand|pourquoi|combien)/.test(t);
    return nbMots <= 5 && /\d|enfant|adulte|encein|grossess|clairance|renal|\bado|nourrisson|age/.test(t);
  }

  /** Tout ce que les règles savent dire de la question, sans modèle. */
  analyse(texte) {
    const { t: lu, corrections } = this.ecriture.lit(texte);
    const t = nu(lu);
    const j = jetons(lu);
    const maladies = this.reperage.maladiesDe(j);
    const molecules = this.reperage.moleculesDe(j);
    const autre = molecules.length ? null : this.reperage.autreMedicament(j);
    const lignes = lignesPour(this.doses, molecules, maladies.fiches, t);
    const cas = CAS.test(t);
    const lesion = LESION.test(t);
    const cherche = CHERCHE_DIAGNOSTIC.test(t);
    const veutDose = DEMANDE_DOSE.test(t) || (PEUT_ETRE_DOSE.test(t) && !AUTRE_QUE_DOSE.test(t));
    const inconnue = maladies.noms.length && !maladies.fiches.length ? maladies.noms[0] : null;
    return { lu, corrections, t, maladies, molecules, autre, lignes, cas, lesion, cherche, veutDose, inconnue };
  }

  /** Voie choisie par les règles seules : sert de repli, et de garde-fou pour les doses. */
  voieParRegles(a, liste, score, texte) {
    const { t, maladies, molecules, autre, lignes, cas, lesion, cherche, veutDose, inconnue } = a;
    const casSansReponse = cas && lesion;
    if (molecules.length && lignes.length && !cherche && (veutDose || maladies.fiches.length || !lesion)) {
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
    const liste = candidats(this.documents, score, { fiches: a.maladies.fiches, verrou });
    return { score, liste };
  }

  async #parSens(texte) { try { return await this.sens.scores(texte); } catch { return null; } }

  async #pseudonymise(texte) {
    try {
      const r = await this.sens.pseudo(texte);
      return r.actif ? appliquePseudo(texte, r.entites) : { t: texte, ote: [] };
    } catch { return { t: texte, ote: [] }; }
  }

  /**
   * @param {{ question: string, avant?: { sujet: string, voie: string }, ecartees?: { n: string, s: string[] }[], nouveau?: boolean }} m
   * @param {{ avecModele?: boolean }} o avecModele : false quand le plafond du jour est atteint
   */
  async repond({ question, avant, ecartees = [], nouveau = false }, { avecModele = true } = {}) {
    const propre = nettoie(question);
    // « embolie pulmonaire », tapé en réponse à « EP, dans quel sens ? », complète la question d'avant.
    const attendu = avant?.voie === 'precision' && !nouveau ? this.ecriture.aPreciser(avant.sujet) : null;
    const sensDit = attendu?.sens.find((x) => nu(propre.t).includes(nu(x).split(' (')[0]));
    const suite = !sensDit && !nouveau && this.estSuite(propre.t, avant);
    const sujetBrut = sensDit ? remplace(avant.sujet, attendu.ecrit, sensDit) : suite ? `${avant.sujet.replace(/[\s.?!]+$/, '')}, ${propre.t.replace(/^et\s+/i, '').replace(/^\p{Lu}(?=\p{Ll}|\s)/u, (c) => c.toLowerCase())}` : propre.t;
    const base = { suite: suite || Boolean(sensDit), propre: propre.t, ote: propre.ote, doute: propre.doute, sujet: nettoie(sujetBrut).t };
    if (avant?.sujet && !base.suite && !nouveau) ecartees = []; // un autre patient : ses signes n'ont pas été vérifiés

    // 1. Urgences, par règles : réponse immédiate, sans rien envoyer.
    const regle = lireUrgence(base.sujet, ecartees);
    if (regle?.type === 'detresse') return { ...base, voie: 'detresse' };
    if (regle) return { ...base, voie: 'urgence', ...this.#urgence(regle, 'regles') };

    // 2. Second nettoyage, puis recherche et seconde lecture, en parallèle.
    const pseudo = await this.#pseudonymise(base.sujet);
    const texte = pseudo.t;
    base.sujet = texte;
    base.ote = [...new Set([...base.ote, ...pseudo.ote])];
    const a = this.analyse(texte);
    base.corrections = a.corrections;
    // Une faute de frappe ne doit pas cacher un signe grave.
    const relue = a.lu === texte ? null : lireUrgence(a.lu, ecartees);
    if (relue?.type === 'urgence') return { ...base, voie: 'urgence', ...this.#urgence(relue, 'regles') };
    const precision = this.ecriture.aPreciser(texte);
    // Le sens le plus grave d'abord : chez un patient, « EP » peut être une embolie pulmonaire.
    const grave = precision && precision.sens.map((x) => lireUrgence(remplace(texte, precision.ecrit, x), ecartees)).find((u) => u?.type === 'urgence');
    const dehors = sansDoute(nettoie(texte)); // ce qui part vers le modèle
    const requete = `${a.lu} ${a.molecules.join(' ')} ${a.autre?.molecule ?? ''}`.trim();
    const modele = avecModele && this.modele.pret;
    const relecture = modele ? relitUrgence(this.modele, dehors, ecartees, this.options).then((r) => ({ lue: true, r }), () => ({ lue: false, r: null })) : Promise.resolve({ lue: false, r: null });
    // Demandée d'avance pour ne pas faire attendre, utilisée seulement si le premier choix hésite.
    const reecriture = modele && !precision ? reecrit(this.modele, dehors, this.options).catch(() => null) : null;
    if (precision) {
      // On ne cherche pas avant de savoir de quoi on parle, mais la seconde lecture des urgences passe d'abord.
      const lecture = await relecture;
      if (lecture.r) return { ...base, voie: 'urgence', ...this.#urgence(this.#nommee(lecture.r, dehors), 'modele') };
      return { ...base, corrections: [], voie: 'precision', precision: { ...precision, urgence: grave?.nom ?? null } };
    }
    const sens = await this.#parSens(sansDoute(nettoie(a.lu))); // lieux et métiers masqués : le service peut être hors du site
    const { score, liste } = this.extraits(a, this.motsCles.scores(requete), sens);
    const montres = this.#montres(liste);
    const choix = modele ? this.#choisit(dehors, montres) : null;
    const [lecture, choisi] = await Promise.all([relecture, choix]);

    const traces = { recherche: sens ? 'sens' : 'mots', choix: choisi ? 'modele' : 'regles', urgences: lecture.lue ? 'deux' : 'une' };
    if (lecture.r) return { ...base, traces, voie: 'urgence', ...this.#urgence(this.#nommee(lecture.r, dehors), 'modele') };

    const r = this.voieParRegles(a, liste, score, a.lu);
    let finale = choisi ? this.#fusionneChoix(a, r, choisi, montres, liste) : this.#sansModele(a, r);
    // Haiku hésite : il a réécrit la question en termes médicaux, on repart du début une fois, pas plus.
    if (choisi && r.voie !== 'dose' && (!choisi.sur || !choisi.choix.length || choisi.genre === 'cas') && !(choisi.genre === 'hors' && choisi.sur)) {
      const seconde = await this.#secondTour(a, r, score, dehors, await reecriture);
      // Un patient décrit le reste : le second tour ne compte que s'il ouvre une fiche, sans maladie apportée par la réécriture.
      const cas = choisi.genre === 'cas';
      const garde = seconde && (cas ? seconde.finale.voie === 'fiche' && !seconde.nommees : seconde.finale.voie === 'fiche' || !['fiche', 'situation'].includes(finale.voie));
      if (garde) { finale = seconde.finale; traces.relance = true; if (finale.voie === 'fiche') base.reformule = seconde.recherche; }
    }
    return { ...base, traces, ...finale, ...this.#contexte(a, finale) };
  }

  #montres(liste) { return [...liste.map((i) => this.documents[i]), ...SITUATIONS.map((s) => ({ type: 'situation', situation: s }))]; }

  #choisit(dehors, montres) {
    return choisit(this.modele, dehors, montres.map((d) => (d.type === 'situation' ? { etiquette: 'Situation clinique', texte: d.situation.nom } : { etiquette: this.etiquette(d), texte: d.texte })), this.options).catch(() => null);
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
    const fiches = [...new Set([...a.maladies.fiches, ...b.maladies.fiches])];
    const verrou = a.molecules.length ? a.lignes.map((x) => this.nbPassages + x.ligne.i) : [];
    const liste = candidats(this.documents, score.map((x, i) => x + autre[i]), { fiches, verrou });
    const montres = this.#montres(liste);
    const choisi = await this.#choisit(dehors, montres);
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

  #urgence({ nom, signes, fiche, repli, selon }, source) {
    const p = fiche && this.fiches[fiche] ? this.passageDe(fiche, repli?.[0] === fiche ? repli[1] : '') : repli ? this.passageDe(repli[0], repli[1]) : null;
    return { urgence: { nom, signes, source, fiche: p, manquante: Boolean(fiche) && !p, selon: (selon ?? []).map((f) => (this.fiches[f] ? this.passageDe(f) : null)).filter(Boolean) } };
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
    if (premier?.type === 'dose') return { voie: 'dose', dose: a.lignes.length ? this.#lignesAffichees(a, ligne) : { lignes: [ligne], autres: [], aucune: false }, passages, incertain };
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
      contexte: { cas: a.cas || diag, diag, ...lacunes(a.t, { cas: a.cas, diag }), extraits },
      // Jamais de texte libre ici : des noms tirés des listes du site.
      sansFiche: a.inconnue,
      horsTableau: a.autre,
      sansLigne: a.molecules.length && !a.lignes.length ? a.molecules : [],
    };
  }
}
