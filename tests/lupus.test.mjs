import { readFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { composeContexte } from '../src/lib/lupus/cas.mjs';
import { adaptees, lignesPour } from '../src/lib/lupus/doses.mjs';
import { cle, Ecriture, remplace } from '../src/lib/lupus/ecriture.mjs';
import { choisit, configModele, relitUrgence } from '../src/lib/lupus/modele.mjs';
import { Lupus, lireDonnees } from '../src/lib/lupus/moteur.mjs';
import { sansDemande } from '../src/lib/lupus/fil.mjs';
import { appliquePseudo, nettoie, sansDoute } from '../src/lib/lupus/nettoyage.mjs';
import { decoupeFiche, lireFiches } from '../src/lib/lupus/passages.mjs';
import { candidats } from '../src/lib/lupus/recherche.mjs';
import { SensApi } from '../src/lib/lupus/sensApi.mjs';
import { nomsCourants, Reperage } from '../src/lib/lupus/reperage.mjs';
import { acces, lireMessage, Plafond } from '../src/lib/lupus/serveur.mjs';
import { lireUrgence, signesLus } from '../src/lib/lupus/urgences.mjs';
import { CAUSES_DE_CHOC, causesDeChoc } from '../src/lib/lupus/chocs.mjs';
import { un } from '../src/lib/lupus/signes.mjs';
import { lireCsv, reporter } from '../scripts/lupus-doses.mjs';

let donnees;
try { donnees = lireDonnees(); } catch { donnees = { ...lireFiches(), ...{ alias: {}, medicaments: { tableau: {}, autres: {} }, doses: [] } }; }

/* ---------- nettoyage ---------- */

test('nettoyage : les données identifiantes partent, le reste demeure', () => {
  const n = nettoie('Mme Durand, 54 ans, née le 12/03/1972, IPP 123456, 06 12 34 56 78, vue au CHU de Rennes par le Dr Martin : nodules du bras');
  for (const x of ['Durand', '1972', '123456', '06 12', 'Rennes', 'Martin']) assert.ok(!n.t.includes(x), x);
  assert.match(n.t, /50-59 ans/);
  assert.match(n.t, /nodules du bras/);
});

test('nettoyage : un âge d’enfant et une durée restent exacts', () => {
  assert.match(nettoie('dupi à 8 ans').t, /8 ans/);
  assert.match(nettoie('psoriasis depuis 30 ans').t, /depuis 30 ans/);
});

test('nettoyage : repasser ne change rien', () => {
  for (const q of ['Mme Durand, 54 ans, nodules', 'homme de 19 ans, acné', 'femme de 93 ans, bulles', 'dupi 8 ans']) {
    const un = nettoie(q).t;
    assert.equal(nettoie(nettoie(un).t).t, un, q);
  }
});

test('nettoyage : lieu et métier signalés à l’écran, masqués avant l’envoi au modèle', () => {
  const n = nettoie('maçon, plaques des mains, habite à Trifouillis');
  assert.equal(n.doute.length, 2);
  assert.equal(sansDoute(n), '[métier], plaques des mains, habite à [lieu]'.replace(/^./, (c) => c.toUpperCase()));
});

test('EDS-Pseudo : les repérages sont retirés, un repérage hors du texte est ignoré', () => {
  const t = 'Patiente Zoé Le Gall, nodules hier';
  const r = appliquePseudo(t, [{ type: 'NOM', debut: 13, fin: 20 }, { type: 'PRENOM', debut: 9, fin: 12 }, { type: 'DATE', debut: 30, fin: 34 }, { type: 'NOM', debut: 90, fin: 99 }]);
  assert.equal(r.t, 'Patiente, nodules hier');
});

/* ---------- urgences ---------- */

const alerte = (q, e) => lireUrgence(nettoie(q).t, e);

test('urgences : constantes chiffrées et signes en mots', () => {
  for (const q of ['hypotension', 'TA 7/4', 'ta à 75/35', 'PAS 78', 'FC 135', 'sat 88', 'FR 32', 'T° 40,2', 'Glasgow 12', 'marbrures', 'il respire mal', 'purpura et fièvre', 'cheville sans pouls et marbrée']) {
    assert.equal(alerte(q)?.type, 'urgence', q);
  }
});

test('urgences : pas d’alerte sur une constante normale, une date, une dose ou un signe nié', () => {
  for (const q of ['TA 13/8', 'FC 72', 'sat 98', 'consultation du 7/4', 'hypertension', "pas d'hypotension", 'mtx 15 mg/semaine', 'psoriasis depuis 40 ans', 'sans fièvre ni purpura']) {
    assert.equal(alerte(q), null, q);
  }
});

test('urgences : écartée, elle revient si un signe nouveau apparaît', () => {
  const u = alerte('TA 7/4');
  assert.equal(alerte('TA 7/4', [{ n: u.nom, s: u.signes }]), null);
  assert.equal(alerte('TA 7/4, marbrures', [{ n: u.nom, s: u.signes }])?.type, 'urgence');
});

test('idées suicidaires : carte à part', () => assert.equal(alerte('ado sous isotrétinoïne, envie de mourir')?.type, 'detresse'));

/* ---------- fiches et recherche ---------- */

test('passages : un par titre, références exclues, ancres d’Astro', () => {
  const { passages } = decoupeFiche('---\ntitre: Essai\n---\n\n## Traitement | sous-titre\n\nIntroduction assez longue pour être gardée comme passage [1, 2].\n\n### Dose de l\'adulte\n\n- **15 mg** par semaine, par voie sous-cutanée, puis adapter [3].\n\n## Références\n\nUn texte qui ne doit jamais sortir dans la recherche.\n');
  assert.deepEqual(passages.map((p) => [p.h2, p.h3, p.ancre]), [['Traitement', '', 'traitement'], ['Traitement', "Dose de l'adulte", 'dose-de-ladulte']]);
  assert.equal(passages[1].texte, '15 mg par semaine, par voie sous-cutanée, puis adapter.');
});

test('verrou : un médicament nommé fait entrer toutes ses lignes et aucune autre', () => {
  const docs = [{ type: 'passage', fiche: 'a' }, { type: 'dose', fiche: 'a' }, { type: 'dose', fiche: 'a' }, { type: 'passage', fiche: 'b' }];
  assert.deepEqual(candidats(docs, [0.1, 0.9, 0, 0.2], { verrou: [2] }), [2, 3, 0]);
  assert.deepEqual(candidats(docs, [0.1, 0.9, 0, 0.2], { fiches: ['a'], verrou: null }), [1, 0, 2, 3]);
});

test('doses : âge, rein et grossesse choisissent la ligne', () => {
  const D = [['Adulte', 1], ['Insuffisance rénale', 2], ['6 à 11 ans', 3]].map(([qui, i]) => ({ base: 'X', fiche: 'f', qui, i }));
  const premiere = (t) => adaptees(lignesPour(D, ['X'], [], t))[0]?.ligne.qui;
  assert.equal(premiere('x pso'), 'Adulte');
  assert.equal(premiere('x clairance 45'), 'Insuffisance rénale');
  assert.equal(premiere('x 8 ans'), '6 à 11 ans');
  assert.equal(premiere('x femme enceinte'), undefined);
});

/* ---------- modèle ---------- */

const CLAUDE = { ...configModele({ ANTHROPIC_API_KEY: 'cle-de-test' }) };
const faux = (reponse, vus = []) => async (url, init) => {
  const corps = JSON.parse(init.body);
  vus.push({ url: String(url), init, corps });
  // Un faux modèle qui ne prévoit pas l'aiguilleur : il se tait, les règles prennent le relais.
  const muet = corps.system.startsWith('Tu accueilles') && !String(reponse).includes('Tu accueilles');
  const r = muet ? new Error('aiguilleur muet') : typeof reponse === 'function' ? reponse(corps) : reponse;
  if (r instanceof Error) throw r;
  return { ok: true, status: 200, json: async () => ({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: JSON.stringify(r) }] }) };
};

test('modèle : appel conforme à l’API, sans paramètre refusé', async () => {
  const vus = [];
  await choisit(CLAUDE, 'q', [{ etiquette: 'e', texte: 't' }], { fetch: faux({ genre: 'question', choix: [1, 0, 0], sur: true }, vus) });
  const { corps, init } = vus[0];
  assert.equal(corps.model, 'claude-haiku-5-5');
  assert.equal(corps.output_config.format.type, 'json_schema');
  assert.equal(init.headers['anthropic-version'], '2026-10-21');
  for (const p of ['temperature', 'top_p', 'top_k']) assert.ok(!(p in corps), p);
});

test('modèle : Mistral, avec ou sans réflexion', async () => {
  const c = configModele({ LUPUS_FOURNISSEUR: 'mistral', MISTRAL_API_KEY: 'cle-de-test' });
  assert.equal(c.effort, 'none');
  assert.equal(configModele({ LUPUS_FOURNISSEUR: 'mistral', MISTRAL_API_KEY: 'x', LUPUS_MODELE: 'mistral-5-nano' }).effort, '');
  const json = JSON.stringify({ genre: 'question', choix: [1], sur: true });
  for (const content of [json, [{ type: 'thinking', thinking: [{ type: 'text', text: 'je lis' }] }, { type: 'text', text: json }]]) {
    let corps;
    const r = await choisit(c, 'q', [{ etiquette: 'e', texte: 't' }], { fetch: async (u, i) => { corps = JSON.parse(i.body); return { ok: true, json: async () => ({ choices: [{ message: { content } }] }) }; } });
    assert.deepEqual(r.choix, [0]);
    assert.equal(corps.reasoning_effort, 'none');
    assert.equal(corps.temperature, 0);
  }
  let nano;
  await choisit({ ...c, modele: 'mistral-5-nano', effort: '' }, 'q', [{ etiquette: 'e', texte: 't' }], { fetch: async (u, i) => { nano = JSON.parse(i.body); return { ok: true, json: async () => ({ choices: [{ message: { content: json } }] }) }; } });
  assert.ok(!('temperature' in nano) && !('reasoning_effort' in nano));
});

test('modèle : un numéro hors liste ou une réponse coupée est refusé', async () => {
  const e = [{ etiquette: 'e', texte: 't' }];
  await assert.rejects(choisit(CLAUDE, 'q', e, { fetch: faux({ genre: 'question', choix: [7], sur: true }) }));
  await assert.rejects(choisit(CLAUDE, 'q', e, { fetch: async () => ({ ok: true, json: async () => ({ stop_reason: 'max_tokens', content: [] }) }) }));
  assert.equal(await relitUrgence(CLAUDE, 'q', [], { fetch: faux({ urgence: false, signes: [], nom: '' }) }), null);
});

/* ---------- chaîne complète, avec les vraies fiches ---------- */

const chaine = (reponses, o = {}) => new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: faux((c) => (c.system.startsWith('Tu relis') ? reponses.urgence ?? { urgence: false, signes: [], nom: '' } : reponses.choix(c))), ...o });
const numero = (corps, regle) => Number(corps.messages[0].content.split('\n').find((l) => regle.test(l))?.split('.')[0] ?? 0);

test('chaîne : le modèle choisit un passage, le site affiche celui de la fiche', async () => {
  const l = chaine({ choix: (c) => ({ genre: 'question', choix: [numero(c, /Fiche Teignes.*viction scolaire/), 0, 0], sur: true }) });
  const r = await l.repond({ question: 'éviction scolaire teigne' });
  assert.equal(r.voie, 'fiche');
  assert.equal(r.passages[0].fiche, 'teignes');
  assert.match(r.passages[0].h3, /viction scolaire/);
});

test('chaîne : une dose choisie est vérifiée par les règles', async () => {
  // Le modèle se trompe exprès de patient : la ligne de l'insuffisant rénal doit quand même être montrée.
  const l = chaine({ choix: (c) => ({ genre: 'question', choix: [numero(c, /Tableau des doses : Méthotrexate ; Psoriasis ; Adulte\]/), 0, 0], sur: true }) });
  const r = await l.repond({ question: 'mtx pso clairance 45' });
  assert.equal(r.voie, 'dose');
  assert.ok(r.dose.lignes.some((x) => /rénale/.test(x.qui)));
  for (const x of [...r.dose.lignes, ...r.dose.autres]) assert.equal(x.base, 'Méthotrexate');
});

test('chaîne : une question de dose montre ses lignes même si le modèle préfère un passage', async () => {
  const l = chaine({ choix: (c) => ({ genre: 'question', choix: [numero(c, /\[Fiche Acné/), 0, 0], sur: true }) });
  const r = await l.repond({ question: 'tolexine acné' });
  assert.equal(r.voie, 'dose');
  assert.equal(r.dose.lignes[0].base, 'Doxycycline');
  assert.ok(r.passages.length > 0);
});

test('chaîne : maladie connue mais sans fiche, une fiche voisine n’est jamais donnée comme réponse', async () => {
  const l = new Lupus({ ...donnees, fiches: donnees.fiches, aVenir: { ...donnees.aVenir } }, { modele: CLAUDE, fetch: faux((c) => (c.system.startsWith('Tu relis') ? { urgence: false, signes: [], nom: '' } : { genre: 'question', choix: [1, 0, 0], sur: true })) });
  const sansFiche = Object.values(donnees.aVenir).find((t) => /^Rosacée$/i.test(t));
  if (!sansFiche) return; // la fiche a été écrite depuis
  const r = await l.repond({ question: 'rosacée oculaire' });
  assert.equal(r.voie, 'contexte');
  assert.equal(r.sansFiche, 'rosacee');
});

test('chaîne : une éruption après un médicament n’est pas une question de dose', async () => {
  const l = new Lupus(donnees, { essai: true });
  assert.notEqual((await l.repond({ question: 'éruption après amoxicilline à J8, pas de fièvre' })).voie, 'dose');
});

test('chaîne : la seconde lecture suffit pour alerter', async () => {
  const l = chaine({ urgence: { urgence: true, signes: ['voix rauque'], nom: 'Anaphylaxie possible' }, choix: () => ({ genre: 'cas', choix: [0], sur: false }) });
  const r = await l.repond({ question: 'voix rauque et langue épaisse après amoxicilline' });
  assert.equal(r.voie, 'urgence');
  assert.equal(r.urgence.source, 'modele');
});

test('chaîne : sans modèle ni service, elle répond quand même', async () => {
  const l = new Lupus(donnees, { essai: true, fetch: async () => { throw new Error('réseau'); }, modele: CLAUDE, sens: { adresse: 'http://nulle-part', jeton: 'x' } });
  assert.equal((await l.repond({ question: 'éviction scolaire teigne' })).passages[0].fiche, 'teignes');
  assert.equal((await l.repond({ question: 'mtx pso' })).voie, 'dose');
  assert.equal((await l.repond({ question: 'TA 7/4' })).voie, 'urgence');
});

test('chaîne : aucune dose non relue en accès public', async () => {
  const l = new Lupus({ ...donnees, doses: donnees.doses.map((d) => ({ ...d, decision: 'a-relire' })) }, {});
  assert.equal(l.doses.length, 0);
  const r = await l.repond({ question: 'mtx pso combien' });
  assert.equal(r.dose, undefined);
  assert.deepEqual(r.sansLigne, ['Méthotrexate']);
});

/** Les tours tels que le navigateur les renvoie. */
const fil = (...r) => r.map((x) => ({ sujet: x.sujet, voie: x.voie, montre: x.montre ?? '', patient: x.patient ?? '', alerte: x.urgence ? { n: x.urgence.nom, s: x.urgence.signes, f: [x.urgence.fiche, ...(x.urgence.causes ?? []).filter((c, i) => c.vu || i < 4).flatMap((c) => c.fiches)].filter(Boolean).map((p) => p.fiche) } : null }));

test('chaîne : discussion, puis nouveau patient', async () => {
  const l = new Lupus(donnees, { essai: true });
  const a = await l.repond({ question: 'dupi DA adulte' });
  const b = await l.repond({ question: 'et à 8 ans ?', fil: fil(a) });
  assert.equal(b.suite, true);
  assert.match(b.dose.lignes[0].qui, /6 à 11 ans/);
  const c = await l.repond({ question: 'autre patient, plaques du dos', fil: fil(a, b) });
  assert.equal(c.voie, 'autre');
});

test('chaîne : rien de ce qui identifie ne part vers le modèle', async () => {
  const vus = [];
  const l = new Lupus(donnees, { modele: CLAUDE, fetch: faux((c) => (c.system.startsWith('Tu relis') ? { urgence: false, signes: [], nom: '' } : { genre: 'cas', choix: [0], sur: false }), vus) });
  await l.repond({ question: 'Mme Durand, 54 ans, nodules du bras depuis 2 mois, habite à Rennes' });
  assert.equal(vus.length, 5); // aiguilleur, choix, urgences, réécriture, fiches à ouvrir ; pas de relecture sans piste
  for (const v of vus) assert.ok(!/Durand|54 ans|Rennes/.test(v.init.body));
});

/* ---------- serveur ---------- */

test('accès : fermé par défaut, réservé avec « coffre », ouvert avec « oui »', () => {
  const r = new Request('http://x/');
  assert.equal(acces(r, {}), 'ferme');
  assert.equal(acces(r, { LUPUS_ACTIF: 'coffre', SESSION_SECRET: 's'.repeat(32) }), 'code');
  assert.equal(acces(r, { LUPUS_ACTIF: 'oui' }), 'ouvert');
});

test('plafond du jour : au-delà, plus d’appel ; il repart le lendemain', () => {
  const p = new Plafond(2);
  const j = new Date('2026-12-22T10:00:00Z');
  assert.deepEqual([p.prendre(j), p.prendre(j), p.prendre(j)], [true, true, false]);
  assert.equal(p.prendre(new Date('2026-12-23T10:00:00Z')), true);
});

test('message : borné et vérifié', () => {
  assert.equal(lireMessage({}), null);
  assert.equal(lireMessage({ question: 'a'.repeat(9000) }).question.length, 1500);
  assert.deepEqual(lireMessage({ question: 'x', fil: [{ sujet: 's', voie: 'piège', alerte: { n: 'N', s: ['a', 3] } }, { voie: 'fiche' }], ecartees: [{ n: 'N', s: ['a', 3] }, null] }), { question: 'x', fil: [{ sujet: 's', voie: 'rien', montre: '', patient: '', alerte: { n: 'N', s: ['a'], f: [] } }], ecartees: [{ n: 'N', s: ['a'] }], nouveau: false, lie: false });
  const long = lireMessage({ question: 'x', fil: Array.from({ length: 20 }, (_, i) => ({ sujet: `s${i}`, voie: 'fiche' })) }).fil.map((t) => t.sujet);
  assert.deepEqual(long, ['s0', 's15', 's16', 's17', 's18', 's19']); // le problème de départ reste
});

test('décisions du tableau : seules « Valider » et « Corriger » remplies ouvrent une ligne', () => {
  const D = ['A', 'B', 'C', 'D'].map((molecule) => ({ molecule, maladie: 'Acné', qui: 'Adulte', dose: 'ancienne', note: 'n', decision: 'a-relire' }));
  const T = lireCsv('Maladie,Molécule,Pour qui,Posologie de la fiche,Décision,Correction\nAcné,A,Adulte,"1 mg, matin",Valider,\nAcné,B,Adulte,2 mg,Corriger,3 mg\nAcné,C,Adulte,2 mg,Corriger,\n');
  const { lignes, alertes } = reporter(D, T);
  assert.deepEqual(lignes.map((l) => [l.dose, l.decision]), [['1 mg, matin', 'valide'], ['3 mg', 'corrige'], ['ancienne', 'a-relire'], ['ancienne', 'a-relire']]);
  assert.equal(alertes.length, 2);
});

test('contexte à copier : ce qui manque est dit, rien n’est inventé', () => {
  const t = composeContexte({ texte: 'Nodules du bras', diag: true, manque: ['le terrain'], questions: ['Ulcération ou croûte ?'], extraits: [], reponses: { 'Ulcération ou croûte ?': 'oui' } });
  assert.match(t, /Ulcération ou croûte \? oui/);
  assert.match(t, /Non renseigné \(ne suppose rien\) :\n- Le terrain/);
});

test('repérage : une fiche est reconnue par son nom courant, pas seulement par son titre', () => {
  assert.deepEqual(nomsCourants('Lyme (maladie de)').noms, ['lyme']);
  assert.deepEqual(nomsCourants('Goutte : manifestations cutanées (tophus)').noms, ['goutte', 'tophus']);
  assert.deepEqual(nomsCourants('Gougerot-Sjögren (maladie de)').parts, ['gougerot', 'sjogren']);
  const r = new Reperage({ fiches: { k: { nom: 'Kaposi (maladie ou sarcome de)' }, kj: { nom: 'Kaposi-Juliusberg (syndrome de)' } }, aVenir: {}, alias: {}, medicaments: { tableau: {}, autres: {} } });
  assert.deepEqual(r.maladiesDe('sarcome de kaposi').fiches, ['k']);
  assert.deepEqual(r.maladiesDe('syndrome de kaposi-juliusberg').fiches, ['kj']);
});

const ecriture = () => new Ecriture({
  textes: ['prurit enfant enfant et traitement traitement'], maladies: ['psoriasis', 'syphilis', 'pemphigoide bulleuse', 'gale'],
  medicaments: new Map([['valaciclovir', 'Valaciclovir'], ['valganciclovir', 'valganciclovir'], ['ivermectine', 'Ivermectine'], ['prednisone', 'Prednisone'], ['prednisolone', 'prednisolone'], ['methotrexate', 'Méthotrexate']]),
  abreviations: { plusieursSens: { EP: ['érythème polymorphe', 'embolie pulmonaire'] }, maladies: { PB: ['pemphigoïde bulleuse', 'maj'], HS: ['hidradénite suppurée'], LP: ['lichen plan', 'maj', 'sans médicament'] }, courantes: { TTT: 'traitement' } },
});

test('écriture : fautes de frappe et abréviations comprises, et montrées', () => {
  const e = ecriture();
  assert.equal(cle('siphilis'), cle('syphilis'));
  assert.deepEqual(e.lit('psoriazis enfant'), { t: 'psoriasis enfant', corrections: [{ ecrit: 'psoriazis', lu: 'psoriasis' }] });
  assert.equal(e.lit('galle ttt').t, 'gale traitement');
  assert.equal(e.lit('PB traitement').t, 'pemphigoïde bulleuse traitement');
  assert.equal(e.lit('pb traitement').t, 'pb traitement'); // « pb » : problème
  assert.equal(e.lit('hs traitement').t, 'hidradénite suppurée traitement');
  assert.equal(e.lit('methotrexate LP').t, 'methotrexate LP'); // libération prolongée
});

test('écriture : un médicament n\'est jamais pris pour un autre', () => {
  const e = ecriture();
  assert.equal(e.lit('valganciclovir').t, 'valganciclovir');
  assert.equal(e.lit('metotrexate').t, 'methotrexate');
  assert.equal(e.lit('ivermec').t, 'ivermectine');
  assert.equal(e.lit('predniso').t, 'predniso'); // deux suites possibles
  const r = new Reperage({ fiches: {}, aVenir: {}, alias: {}, medicaments: { tableau: { valaciclovir: ['Valaciclovir'] }, autres: { valganciclovir: 'valganciclovir' } } });
  assert.deepEqual(r.moleculesDe('dose valganciclovir'), []);
  assert.equal(r.autreMedicament('dose valganciclovir').molecule, 'valganciclovir');
});

test('écriture : une abréviation à plusieurs sens se demande, elle ne se devine pas', () => {
  const e = ecriture();
  assert.deepEqual(e.aPreciser('nécrose, AVK arrêtés, EP'), { ecrit: 'EP', sens: ['érythème polymorphe', 'embolie pulmonaire'] });
  assert.equal(e.lit('EP traitement').t, 'EP traitement');
  assert.equal(e.aPreciser('érythème polymorphe, EP récidivant'), null); // déjà dit
  assert.equal(e.aPreciser('ep traitement'), null);
  assert.equal(remplace('EP chez un adulte', 'EP', 'embolie pulmonaire'), 'embolie pulmonaire chez un adulte');
});

test('urgences : embolie pulmonaire chez un patient, pas en antécédent ni en question de cours', () => {
  assert.equal(lireUrgence('homme 70 ans, nécrose de jambe, AVK arrêtés il y a 5 jours, embolie pulmonaire')?.nom, 'Embolie pulmonaire');
  assert.equal(lireUrgence('homme 70 ans, antécédent d\'embolie pulmonaire, prurit depuis 2 mois'), null);
  assert.equal(lireUrgence('risque d\'embolie pulmonaire et pemphigoïde chez un homme'), null);
});

test('repérage : « syndrome » seul ne désigne aucune fiche', () => {
  assert.deepEqual(nomsCourants('VEXAS (syndrome)').noms, ['vexas']);
});

test('nettoyage : l\'âge d\'un adulte devient une tranche, celui d\'un enfant reste', () => {
  const t = (q) => nettoie(q).t;
  assert.equal(t('Homme 70 ans, nécrose'), 'Homme 70-79 ans, nécrose');
  assert.equal(t('Homme 70-79 ans, nécrose'), 'Homme 70-79 ans, nécrose');
  assert.equal(t('Femme 45a prurit'), 'Femme 40-49 ans prurit');
  assert.equal(t('Patient (72), bulles'), 'Patient 70-79 ans, bulles');
  assert.equal(t('H58, plaques'), 'H 50-59 ans, plaques');
  assert.equal(t('Femme de 67 ans'), 'Femme de 65-69 ans');
  assert.equal(t('Fille de 8 ans, 25 kg'), 'Fille de 8 ans, 25 kg');
  assert.equal(t('Psoriasis depuis 20 ans'), 'Psoriasis depuis 20 ans');
  assert.equal(t('Femme 40 mg de prednisone'), 'Femme 40 mg de prednisone');
  assert.match(t('Homme né le 12/03/1952, bulles'), /^Homme 70-79 ans|^Homme 80-89 ans/);
  assert.match(t('Patiente née en 1952'), /(70-79|80-89) ans/);
  assert.equal(t(t('H58 né en 1968')), t('H58 né en 1968'));
});

test('nettoyage : une ville devient sa région ou son pays, les origines restent', () => {
  const t = (q) => nettoie(q).t;
  assert.equal(t('Habite à Marseille, nodules'), "Habite à [Provence-Alpes-Côte d'Azur], nodules");
  assert.equal(t('Retour de Dakar, ulcère'), 'Retour de [Sénégal], ulcère');
  assert.equal(t("Originaire d'Alger, vit à Vannes"), "Originaire d'[Algérie], vit à [Bretagne]");
  for (const q of ["Originaire d'Algérie, papules", 'Né au Mali, vit en Bretagne', "D'origine maghrébine, phototype V", "Bouton d'Alep, traitement", 'Classification de Vienne', 'Plaques sur Tours de bras']) {
    assert.equal(t(q), q);
    assert.deepEqual(nettoie(q).doute, []);
  }
  assert.equal(t('Habite 12 rue des Lilas, 13005 Marseille'), "Habite à [Provence-Alpes-Côte d'Azur]");
  assert.equal(t(t('Habite à Marseille')), t('Habite à Marseille'));
});

test('sens par API : vecteurs calculés une seule fois, le bon passage en tête, rien sans dossier durable', async () => {
  const dossier = mkdtempSync(join(tmpdir(), 'vecteurs-'));
  const appels = [];
  // Faux modèle : « enceinte » et « attend un bébé » donnent la même direction.
  const vecteur = (t) => Array.from({ length: 1024 }, (_, i) => (/enceinte|bébé/.test(t) ? i % 2 : (i + 1) % 2) + (i % 7) / 100);
  const faux = async (url, o) => { const { input } = JSON.parse(o.body); appels.push(input.length); return new Response(JSON.stringify({ data: input.map((t, index) => ({ index, embedding: vecteur(t) })) })); };
  const textes = [...Array.from({ length: 40 }, (_, i) => `passage ${i}`), 'femme enceinte'];
  const a = new SensApi(textes, { cle: 'x', dossier, fetch: faux });
  assert.equal(await a.declarer(), true);
  assert.deepEqual(appels.sort((x, y) => x - y), [16, 25]);
  const s = await a.scores('elle attend un bébé');
  assert.equal(s.indexOf(Math.max(...s)), 40);
  appels.length = 0;
  const b = new SensApi([...textes, 'nouveau'], { cle: 'x', dossier, fetch: faux });
  await b.declarer();
  assert.deepEqual(appels, [1]); // seul le nouveau passage est calculé
  assert.equal(new SensApi(textes, { cle: 'x', dossier: join(dossier, 'absent'), fetch: faux }).actif, false);
});

test('sens par API : clé refusée, pas d\'insistance', async () => {
  let n = 0;
  const a = new SensApi(['a'], { cle: 'x', dossier: mkdtempSync(join(tmpdir(), 'vecteurs-')), fetch: async () => { n++; return new Response('', { status: 401 }); }, pause: 1 });
  await assert.rejects(a.declarer());
  assert.equal(n, 1);
  assert.equal(await a.scores('q'), null);
});

test('aiguillage : « prise de sang avant de commencer » demande un bilan, pas une dose', async () => {
  const l = new Lupus(donnees, { essai: true });
  assert.notEqual((await l.repond({ question: "prise de sang avant de commencer l'isotrétinoïne" })).voie, 'dose');
  assert.equal((await l.repond({ question: 'isotrétinoïne dose' })).voie, 'dose');
});

test('aller-retour : Haiku hésite, réécrit, et Lupus cherche une seconde fois', async () => {
  const vus = [];
  const repond = (premierSur) => {
    let tour = 0;
    return faux((c) => {
      if (c.system.startsWith('Tu relis')) return { urgence: false, signes: [], nom: '' };
      if (c.system.startsWith('Tu réécris')) return { recherche: 'pédiculose du cuir chevelu, poux, méthotrexate', partie: 'traitement' };
      tour += 1;
      const extraits = c.messages[0].content.split('\n').filter((x) => /^\d+\. \[/.test(x));
      vus.push(extraits);
      const poux = extraits.findIndex((x) => /pou|pédiculose/i.test(x)) + 1;
      return tour === 1 ? { genre: 'question', choix: [premierSur ? 1 : 0, 0, 0], sur: premierSur } : { genre: 'question', choix: [poux, 0, 0], sur: true };
    }, []);
  };
  const q = 'des bêtes dans la tête du petit, quel produit';
  const hesite = await new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: repond(false) }).repond({ question: q });
  assert.equal(hesite.traces.relance, true);
  assert.equal(hesite.voie, 'fiche');
  assert.match(hesite.reformule, /poux/);
  assert.equal(vus.length, 2);
  // La réécriture a glissé un médicament : aucune ligne de dose ne s'ouvre pour autant.
  assert.ok(vus[1].every((x) => !/^\d+\. \[Dose/i.test(x) && !/Tableau/i.test(x.split(']')[0])));
  vus.length = 0;
  const sur = await new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: repond(true) }).repond({ question: q });
  assert.equal(vus.length, 1); // sûr : pas de second tour
  assert.equal(sur.reformule, undefined);
});

test('aller-retour : une réécriture qui nomme une maladie ne transforme pas un patient décrit en diagnostic', async () => {
  const q = 'homme de 60 ans, des plaques qui grattent sur les coudes depuis trois mois';
  let tour = 0;
  const f = faux((c) => {
    if (c.system.startsWith('Tu relis')) return { urgence: false, signes: [], nom: '' };
    if (c.system.startsWith('Tu réécris')) return { recherche: 'plaques prurigineuses des coudes, psoriasis', partie: 'traitement' };
    tour += 1;
    return tour === 1 ? { genre: 'cas', choix: [0, 0, 0], sur: false } : { genre: 'question', choix: [1, 0, 0], sur: true };
  });
  const r = await new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: f }).repond({ question: q });
  assert.notEqual(r.voie, 'fiche');
  assert.equal(r.reformule, undefined);
});

test('aller-retour : une panne de la réécriture laisse le premier résultat', async () => {
  const f = faux((c) => (c.system.startsWith('Tu relis') ? { urgence: false, signes: [], nom: '' } : c.system.startsWith('Tu réécris') ? new Error('panne') : { genre: 'question', choix: [1, 0, 0], sur: false }));
  const r = await new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: f }).repond({ question: 'traitement de la gale' });
  assert.equal(r.voie, 'fiche');
  assert.equal(r.traces.relance, undefined);
});

test('modèle : une clé refusée se lit dans le journal, sans le texte de la question', async (c) => {
  const lignes = [];
  c.mock.method(console, 'error', (x) => lignes.push(x));
  c.mock.timers.enable({ apis: ['Date'], now: Date.now() + 3_600_000 });
  const refus = (status, message) => async () => new Response(JSON.stringify({ error: { type: 'x', message } }), { status });
  const r = await new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: refus(401, 'invalid x-api-key') }).repond({ question: 'traitement de la gale' });
  assert.equal(r.voie, 'fiche'); // Lupus continue par mots-clés
  assert.deepEqual(lignes, ['[lupus] modèle : réponse 401, clé refusée ou expirée']);
  c.mock.timers.tick(61_000);
  await new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: refus(400, 'must include the anthropic-workspace-id header') }).repond({ question: 'traitement de la gale' });
  assert.match(lignes[1], /LUPUS_ESPACE/);
  assert.ok(lignes.every((x) => !/gale/.test(x)));
});

test('modèle : l’espace de travail n’est envoyé que s’il est réglé', async () => {
  const vus = [];
  const f = faux({ genre: 'question', choix: [1, 0, 0], sur: true }, vus);
  await new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: f }).repond({ question: 'traitement de la gale' });
  assert.ok(vus.length && vus.every((v) => !('anthropic-workspace-id' in v.init.headers)));
  vus.length = 0;
  await new Lupus(donnees, { essai: true, modele: configModele({ ANTHROPIC_API_KEY: 'x', LUPUS_ESPACE: 'wrkspc_1' }), fetch: f }).repond({ question: 'traitement de la gale' });
  assert.ok(vus.length && vus.every((v) => v.init.headers['anthropic-workspace-id'] === 'wrkspc_1'));
});

test('urgences : une tension basse seule ne nomme aucune cause, et se lit sans espace', async () => {
  for (const q of ['TA 7/4', 'TA7/4', 'T.A 7/4', 'PAS75']) {
    const u = lireUrgence(q);
    assert.equal(u?.nom, 'Hypotension : état de choc possible', q);
    assert.equal(u.fiche, undefined);
  }
  for (const q of ['TA12/7', 'ta 13', 'fc80', 'sat98', 'mtx 7.5']) assert.equal(lireUrgence(q), null, q);
  assert.equal(lireUrgence('éruption et TA 7/4').nom, 'Éruption avec signe de choc');
  assert.equal(lireUrgence('éruption, TA 7/4, tampon').nom, 'Choc toxique');
  // Écartée sous ce nom, elle ne revient pas sous un autre.
  assert.equal(lireUrgence('TA 7/4', [{ n: 'Hypotension : état de choc possible', s: lireUrgence('TA 7/4').signes }]), null);
  const r = await new Lupus(donnees, { essai: true }).repond({ question: 'TA7/4' });
  assert.equal(r.urgence.fiche, null);
});

test('urgences : le modèle ne peut pas donner une cause à un signe isolé', async () => {
  const f = faux((c) => (c.system.startsWith('Tu relis') ? { urgence: true, signes: ['marbré'], nom: 'Choc toxique' } : { genre: 'cas', choix: [0, 0, 0], sur: false, recherche: '', partie: '' }));
  const r = await new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: f }).repond({ question: 'très gris' });
  assert.equal(r.voie, 'urgence');
  assert.equal(r.urgence.nom, 'Signe de gravité');
  assert.equal(r.urgence.fiche, null);
});

/* ---------- une discussion, un problème ---------- */

/** Joue une discussion entière, comme le navigateur. */
const joue = async (l, messages) => {
  const tours = [];
  for (const m of messages) tours.push(await l.repond({ question: m, fil: fil(...tours.filter((r) => r.voie !== 'autre')) }));
  return tours;
};

test('fil : les questions suivantes restent sur la maladie et le médicament de départ', async () => {
  const l = new Lupus(donnees, { essai: true });
  const [a, bilan, rein] = await joue(l, ['mtx pso', 'quel bilan avant ?', 'clairance 45']);
  assert.equal(a.voie, 'dose');
  assert.equal(bilan.voie, 'fiche'); // la dose n'est pas répétée
  assert.match(bilan.sujet, /Méthotrexate, Psoriasis/);
  assert.equal(rein.voie, 'dose');
  assert.match(rein.sujet, /Psoriasis/);
  const [, igiv] = await joue(l, ['kawasaki traitement', 'et si la fièvre persiste après les IgIV ?']);
  assert.match(igiv.sujet, /Kawasaki/); // une fiche de traitement ne remplace pas la maladie
  assert.match(igiv.titre, /Kawasaki/);
});

test('fil : un autre sujet demande une autre discussion, sauf si la personne dit que c’est le même', async () => {
  const l = new Lupus(donnees, { essai: true });
  const [a, b] = await joue(l, ['kawasaki critères', 'dose méthotrexate psoriasis']);
  assert.equal(b.voie, 'autre');
  assert.equal(b.dose, undefined);
  const c = await l.repond({ question: 'dose méthotrexate psoriasis', fil: fil(a), lie: true });
  assert.equal(c.voie, 'dose');
});

test('fil : le patient se complète mot pour mot, et l’alerte tient compte de tout', async () => {
  const l = new Lupus(donnees, { essai: true });
  const [, chien, sans] = await joue(l, ['homme de 50 ans, nodules du bras depuis 2 mois', 'il a un chien', 'pas de fièvre']);
  assert.match(sans.patient, /nodules du bras depuis 2 mois, il a un chien, pas de fièvre$/);
  assert.equal(chien.voie, 'contexte');
  const [, fievre] = await joue(l, ['purpura des jambes chez un homme', '39 depuis hier']);
  assert.equal(fievre.urgence?.nom, 'Purpura fulminans');
});

test('fil : après une alerte, on peut poser une question ; un signe nouveau alerte de nouveau', async () => {
  const l = new Lupus(donnees, { essai: true });
  const [a, quoi, signe, encore] = await joue(l, ['TA 7/4', 'conduite à tenir ?', 'marbrures', 'quel antibiotique ?']);
  assert.equal(a.voie, 'urgence');
  assert.equal(quoi.voie, 'selon');
  assert.ok(quoi.passages.some((p) => p.fiche === 'anaphylaxie' && /Conduite/.test(p.h2)));
  assert.equal(quoi.rappel.n, 'Hypotension : état de choc possible');
  assert.equal(signe.voie, 'urgence');
  assert.notEqual(encore.voie, 'urgence');
  assert.ok(encore.rappel);
  // Écartée : plus de rappel.
  const e = await l.repond({ question: 'conduite à tenir ?', fil: fil(a), ecartees: [{ n: a.urgence.nom, s: a.urgence.signes }] });
  assert.equal(e.rappel, null);
  // Un autre patient n'hérite pas des signes écartés pour le premier.
  const n = await l.repond({ question: 'autre patient, TA 7/4', fil: fil(a), ecartees: [{ n: a.urgence.nom, s: ['TA 7/4'] }] });
  assert.equal(n.voie, 'urgence');
});

test('fil : la question complète du modèle est refusée au moindre ajout ou oubli', async () => {
  const relie = (r) => faux((c) => {
    if (c.system.startsWith('Tu accueilles')) return r;
    if (c.system.startsWith('Tu relis')) return { urgence: false, signes: [], nom: '' };
    if (c.system.startsWith('Tu réécris')) return { recherche: 'x', partie: '' };
    return { genre: 'question', choix: [1, 0, 0], sur: true };
  });
  const a = await new Lupus(donnees, { essai: true }).repond({ question: 'mtx pso' });
  const suite = (r, question = 'quel bilan avant ?', plus = {}) => new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: relie(r) }).repond({ question, fil: fil(a), ...plus });
  assert.equal((await suite({ lien: 'question', complet: 'Bilan avant méthotrexate dans le psoriasis' })).sujet, 'Bilan avant méthotrexate dans le psoriasis');
  for (const complet of ['Bilan avant méthotrexate et ciclosporine dans le psoriasis', 'Bilan avant méthotrexate dans le psoriasis et la gale', 'Bilan avant méthotrexate 15 mg dans le psoriasis', '']) {
    assert.match((await suite({ lien: 'question', complet })).sujet, /^Quel bilan avant, Méthotrexate, Psoriasis/, complet);
  }
  // Le rein déjà dit n'est jamais perdu quand un médicament est en jeu.
  const b = await new Lupus(donnees, { essai: true }).repond({ question: 'mtx pso clairance 45' });
  const c = await new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: relie({ lien: 'question', complet: 'Dose de méthotrexate dans le psoriasis à 70 ans' }) }).repond({ question: 'et à 70 ans ?', fil: fil(b) });
  assert.match(c.sujet, /clairance 45/);
  // « Autre » : pas de réponse, sauf si la personne insiste ; un message trop court reste dans la discussion.
  assert.equal((await suite({ lien: 'autre', complet: '' }, 'quelle éviction scolaire pour les poux')).voie, 'autre');
  assert.notEqual((await suite({ lien: 'autre', complet: '' }, 'quelle éviction scolaire pour les poux', { lie: true })).voie, 'autre');
  assert.notEqual((await suite({ lien: 'autre', complet: '' }, 'surveillance ?')).voie, 'autre');
});

test('fil : même patient, nouvelle maladie : la réponse porte sur la nouvelle, le reste est le terrain', async () => {
  // Discussion de Thomas, 26/12/2026 : méthotrexate, psoriasis et rein, puis la gale. Lupus répondait sur l'acitrétine.
  const vus = [];
  const complet = 'Puis-je prescrire le traitement de la gale à un patient avec insuffisance rénale traité par méthotrexate pour psoriasis ?';
  const reseau = faux((c) => {
    if (c.system.startsWith('Tu accueilles')) return { lien: 'question', complet };
    if (c.system.startsWith('Tu relis')) return { urgence: false, signes: [], nom: '' };
    if (c.system.startsWith('Tu réécris')) return { recherche: `${complet} interactions et adaptation posologique`, partie: 'traitement' };
    vus.push(c.messages[0].content);
    return { genre: 'question', choix: [1, 0, 0], sur: false };
  });
  const a = await new Lupus(donnees, { essai: true }).repond({ question: 'méthotrexate psoriasis insuffisance rénale' });
  const l = new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: reseau });
  const r = await l.repond({ question: 'puis-je prescrire un traitement de la gale ?', fil: fil(a) });
  assert.equal(r.sujet, complet); // la question reste reliée au patient
  assert.equal(r.voie, 'fiche');
  assert.ok(r.passages.every((p) => p.fiche === 'gale'));
  assert.equal(vus.length, 2); // les deux recherches
  for (const m of vus) {
    assert.ok((m.match(/Fiche Gale >/g) ?? []).length >= 10);
    assert.doesNotMatch(m, /Fiche Psoriasis >|Tableau des doses : Méthotrexate/);
    assert.match(m, /Fiche Gale > Situations particulières > Immunodéprimé/);
    assert.match(m, /Fiche Gale > Traitements locaux/);
  }
  // Une ligne de dose choisie par le modèle suit le rein du patient, même si le médicament n'était pas nommé.
  const zona = faux((c) => {
    if (c.system.startsWith('Tu accueilles')) return { lien: 'question', complet: 'Traitement du zona chez un patient avec insuffisance rénale sous méthotrexate pour psoriasis' };
    if (c.system.startsWith('Tu relis')) return { urgence: false, signes: [], nom: '' };
    if (c.system.startsWith('Tu réécris')) return { recherche: 'x', partie: '' };
    const n = c.messages[0].content.match(/(\d+)\D{0,4}Tableau des doses : Valaciclovir/)?.[1];
    return { genre: 'question', choix: [Number(n), 0, 0], sur: true };
  });
  const z = await new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: zona }).repond({ question: 'traitement du zona ?', fil: fil(a) });
  assert.equal(z.voie, 'dose');
  assert.ok(z.dose.lignes.every((x) => x.molecule === 'Valaciclovir' && /rénale/.test(x.qui)));
  // En un seul message aussi.
  const seul = await new Lupus(donnees, { essai: true }).repond({ question: 'traitement de la gale chez un patient sous méthotrexate pour psoriasis' });
  assert.equal(seul.voie, 'fiche');
  assert.equal(seul.passages[0].fiche, 'gale');
  // Le médicament reste la question quand la maladie nommée est la sienne.
  assert.equal((await new Lupus(donnees, { essai: true }).repond({ question: 'psoriasis sous adalimumab, quelle dose' })).voie, 'dose');
});

test('choix : le modèle voit l’endroit du passage qui parle de la question, pas seulement son début', async () => {
  // Question de Thomas, 26/12/2026 : « Metho prevention grosseSe ». La contraception vient au 57e mot, Haiku proposait le passage sur l'homme.
  const vus = [];
  const recherche = 'méthotrexate : contraception et prévention de la grossesse chez la femme en âge de procréer sous traitement';
  const reseau = faux((c) => {
    if (c.system.startsWith('Tu relis')) return { urgence: false, signes: [], nom: '' };
    if (c.system.startsWith('Tu réécris')) return { recherche, partie: 'contraception' };
    vus.push(c.messages[0].content);
    return { genre: 'question', choix: [1, 0, 0], sur: false };
  });
  const r = await new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: reseau }).repond({ question: 'Metho prevention grosseSe' });
  assert.equal(r.voie, 'fiche');
  assert.deepEqual(r.sansLigne, []); // on ne demande pas de dose
  assert.match(vus[1].split('\n').find((x) => x.includes('> Chez la femme]')), /contraception efficace/);
  assert.ok(vus.every((m) => m.split('\n').every((x) => x.split(' ').length < 110)));
  assert.equal((await new Lupus(donnees, { essai: true }).repond({ question: 'isotrétinoïne contraception' })).voie, 'fiche');
});

test('patient décrit : le modèle nomme des maladies, le site ouvre ses fiches', async () => {
  // Question de Thomas, 28/12/2026 : Lupus répondait « Je n'ai pas de fiche de situation clinique pour ce cas ».
  const question = 'alopécie femme 61 ans avec bordure frontale';
  const avec = (pistes, grave = 0) => new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: faux((c) => {
    if (c.system.startsWith('Tu relis')) return { urgence: false, signes: [], nom: '' };
    if (c.system.startsWith('Tu réécris')) return { recherche: 'recul de la lisière frontale', partie: '' };
    if (c.system.startsWith('Un professionnel')) {
      const numero = (titre) => Number(c.messages[0].content.match(new RegExp(`(\\d+)\\. ${titre}`))?.[1] ?? 0);
      return { pistes: pistes.map(([nom, titre]) => ({ nom, fiche: titre ? numero(titre) : 0 })), grave };
    }
    return { genre: 'cas', choix: [0, 0, 0], sur: true };
  }) });
  const r = await avec([['alopécie frontale fibrosante', 'Alopécie frontale fibrosante'], ['alopécie de traction', 'Alopécie de traction'], ['pseudopelade de Brocq', '']]).repond({ question });
  assert.equal(r.voie, 'pistes');
  assert.deepEqual(r.pistes.fiches.map((p) => p.fiche), ['alopecie-frontale-fibrosante', 'alopecie-traction']);
  assert.ok(r.pistes.fiches.every((p) => p.h2 === 'Clinique' && !p.precis && !p.grave));
  assert.deepEqual(r.pistes.sansFiche, ['pseudopelade de Brocq']); // dit, pas caché
  assert.match(r.montre, /^Fiches à comparer : Alopécie frontale fibrosante/);
  // Le nom précis reste écrit quand la fiche est plus large ; la maladie à ne pas manquer est signalée.
  const l = await avec([['syndrome de Lyell', 'Toxidermies'], ['nécrolyse épidermique toxique', 'Toxidermies']], 2).repond({ question: 'plaques rouges du tronc chez une femme de 40 ans depuis 3 jours' });
  assert.deepEqual(l.pistes.fiches.map((p) => [p.fiche, p.precis, p.grave]), [['toxidermies', 'syndrome de Lyell', true]]);
  // Rien d'utile, un numéro inventé ou une panne : le contexte à copier, comme avant.
  assert.equal((await avec([]).repond({ question })).voie, 'contexte');
  assert.equal((await new Lupus(donnees, { essai: true }).repond({ question })).voie, 'contexte');
});

test('lésions décrites sans nom, « quel traitement ? » : les maladies possibles d’abord, ouvertes au traitement', async () => {
  // Essai de Thomas, 28/12/2026 : Lupus ouvrait le traitement du pityriasis rosé, en disant ne pas être sûr.
  const avec = (sur, pistes = ['Dermatite atopique', 'Gale']) => new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: faux((c) => {
    const m = c.messages[0].content;
    if (c.system.startsWith('Tu relis')) return { urgence: false, signes: [], nom: '' };
    if (c.system.startsWith('Tu réécris')) return { recherche: 'plaques prurigineuses des plis du coude chez le nourrisson, traitement', partie: 'traitement' };
    if (c.system.includes('Voici des extraits')) return { fiches: [Number(m.match(/(\d+)\. \[Dermatite atopique\]/)[1])], grave: 0 };
    if (c.system.startsWith('Un professionnel')) { if (!pistes) throw new Error('panne'); return { pistes: pistes.map((nom) => ({ nom, fiche: Number(m.match(new RegExp(`(\\d+)\\. ${nom}\\n`))[1]) })), grave: 0 }; }
    return { genre: 'question', choix: [1, 2, 3], sur };
  }) });
  for (const question of ['plaques qui grattent aux plis des coudes chez un bébé, quel traitement ?', 'plaques qui grattent aux plis des coudes chez un bébé, que faire']) {
    const r = await avec(false).repond({ question });
    assert.equal(r.voie, 'pistes');
    assert.equal(r.pistes.soin, true);
    assert.deepEqual(r.pistes.fiches.map((p) => p.fiche), ['dermatite-atopique', 'gale']);
    assert.ok(r.pistes.fiches.every((p) => /^Traitement/.test(p.h2)));
  }
  const question = 'plaques qui grattent aux plis des coudes chez un bébé, quel traitement ?';
  // Sûr de lui, ou modèle en panne : comme avant. Une maladie nommée n'est pas concernée.
  assert.equal((await avec(true).repond({ question })).voie, 'fiche');
  assert.equal((await avec(false, null).repond({ question })).voie, 'fiche');
  assert.equal((await avec(false).repond({ question: 'plaques de psoriasis des coudes, quel traitement ?' })).voie, 'fiche');
});

test('hypotension : les causes de choc, celles que le patient évoque d’abord, l’urticaire avec l’anaphylaxie', async () => {
  // Remarque de Thomas, 29/12/2026.
  const l = new Lupus(donnees, { essai: true });
  const un = await l.repond({ question: 'plaques qui grattent aux plis des coudes chez un bébé, quel traitement ?' });
  const deux = await l.repond({ question: 'hypotension', fil: fil(un) });
  const vues = deux.urgence.causes.filter((c) => c.vu);
  assert.deepEqual(vues.map((c) => c.fiches.map((p) => p.fiche)), [['anaphylaxie', 'urticaire-aigue']]);
  assert.equal(deux.urgence.causes[0].vu, true);
  assert.equal(vues[0].fiches[0].h2, 'Conduite immédiate');
  // Toutes les causes restent proposées, et chaque fiche et chaque partie citées existent.
  assert.equal(deux.urgence.causes.length, CAUSES_DE_CHOC.length);
  for (const { fiches } of CAUSES_DE_CHOC) for (const [f, titre] of fiches) {
    const p = l.passageDe(f, titre);
    assert.ok(p && (p.h3 || p.h2) === titre, `${f} : ${titre}`);
  }
  const devant = (q) => causesDeChoc(q)?.filter((c) => c.vu).map((c) => c.fiches[0][0]) ?? null;
  assert.deepEqual(devant('plaques, pas d’urticaire, hypotension'), []);
  assert.deepEqual(devant('a arrêté sa cortisone il y a 3 jours, TA 7/4'), ['corticoides-systemiques']);
  assert.deepEqual(devant('eczéma, vésicules, hypotension'), ['syndrome-de-kaposi-juliusberg']);
  assert.ok(devant('purpura et fièvre à 39, en choc').includes('purpura-fulminans'));
  assert.equal(devant('plaques qui grattent'), null);
});

test('aiguilleur : Haiku en tête dit ce que la personne veut, sa phrase part avant la réponse', async () => {
  // Idée de Thomas, 29/12/2026.
  let tete;
  let urgence;
  const l = new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: faux((c) => {
    const m = c.messages[0].content;
    if (c.system.startsWith('Tu accueilles')) return { lien: 'premier', diagnostic: false, precis: '', hors: false, complet: '', phrase: '', ...tete };
    if (c.system.startsWith('Tu relis')) return urgence;
    if (c.system.startsWith('Tu réécris')) return { recherche: 'plaques prurigineuses des plis', partie: '' };
    if (c.system.includes('Voici des extraits')) throw new Error('panne');
    if (c.system.startsWith('Un professionnel')) return { pistes: ['Dermatite atopique', 'Gale'].map((nom) => ({ nom, fiche: Number(m.match(new RegExp(`(\\d+)\\. ${nom}\\n`))[1]) })), grave: 0 };
    return { genre: 'question', choix: [1, 2, 3], sur: true };
  }) });
  const avec = (t, u = { urgence: false, signes: [], nom: '' }) => { tete = t; urgence = u; return l; };
  const dits = [];
  const question = 'plaques qui grattent aux plis des coudes chez un bébé, quel traitement ?';
  // Les deux cases cochées : les maladies possibles, ouvertes au traitement, même si le choix du passage se disait sûr.
  const r = await avec({ diagnostic: true, precis: 'traitement', phrase: 'Bébé, plaques des plis des coudes : je cherche.' }).repond({ question }, { dit: (x) => dits.push(x) });
  assert.equal(r.voie, 'pistes');
  assert.equal(r.pistes.soin, true);
  assert.equal(r.patient, 'Plaques qui grattent aux plis des coudes chez un bébé');
  assert.deepEqual(dits, ['Bébé, plaques des plis des coudes : je cherche.']);
  assert.equal(r.phrase, dits[0]);
  // Une demande de bilan garde son passage, avec les fiches à comparer en dessous.
  const bilan = await avec({ diagnostic: true, precis: 'autre' }).repond({ question: 'éruption rose du tronc chez un ado, c’est contagieux ?' });
  assert.equal(bilan.voie, 'fiche');
  assert.equal(bilan.pistes.fiches.length, 2);
  // La phrase ne peut ajouter ni maladie, ni médicament, ni chiffre.
  for (const phrase of ['C’est une dermatite atopique du bébé.', 'Bébé à traiter par bétaméthasone.', 'Bébé de 18 mois, plaques des plis.']) assert.equal((await avec({ diagnostic: true, phrase }).repond({ question })).phrase, '');
  // Hors sujet : une phrase, et la discussion garde son patient.
  const tour = { sujet: r.sujet, voie: r.voie, montre: r.montre, patient: r.patient };
  const merci = await avec({ lien: 'precision', hors: true, phrase: 'Avec plaisir !' }).repond({ question: 'merci', fil: [tour] });
  assert.equal(merci.voie, 'echange');
  assert.equal(merci.phrase, 'Avec plaisir !');
  assert.equal(merci.patient, r.patient);
  assert.equal(merci.sujet, r.sujet);
  tete = null;
  const panne = await new Lupus(donnees, { essai: true }).repond({ question: 'ok merci', fil: [tour] });
  assert.equal(panne.voie, 'echange');
  assert.equal(panne.patient, r.patient);
  // Les règles gardent la main : un médicament reconnu n'est jamais « hors sujet », une maladie nommée n'est pas à chercher, une urgence passe devant.
  assert.equal((await avec({ hors: true }).repond({ question: 'lyrica dpz' })).voie, 'dose');
  assert.equal((await avec({ diagnostic: true }).repond({ question: 'psoriasis unguéal' })).voie, 'fiche');
  assert.equal((await avec({ hors: true }).repond({ question: 'TA 7/4' })).voie, 'urgence');
  assert.equal((await avec({ hors: true }, { urgence: true, signes: ['malaise'], nom: 'malaise' }).repond({ question: 'il ne répond plus' })).voie === 'echange', false);
});

test('discussion : le patient décrit dans une question reste celui des messages suivants, alerte comprise', async () => {
  // Essai de Thomas, 29/12/2026 : après « … chez un bébé, quel traitement ? », « hypotension » semblait ouvrir une autre discussion.
  const l = new Lupus(donnees, { essai: true });
  const tour = (r) => ({ sujet: r.sujet, voie: r.voie, montre: r.montre, patient: r.patient, alerte: r.urgence ? { n: r.urgence.nom, s: r.urgence.signes } : null });
  const un = await l.repond({ question: 'plaques qui grattent aux plis des coudes chez un bébé, quel traitement ?' });
  assert.equal(un.patient, 'Plaques qui grattent aux plis des coudes chez un bébé');
  const deux = await l.repond({ question: 'hypotension', fil: [tour(un)] });
  assert.equal(deux.voie, 'urgence');
  assert.equal(deux.avant, un.patient);
  assert.equal(deux.patient, 'Plaques qui grattent aux plis des coudes chez un bébé, hypotension');
  // Une précision garde ce qui était demandé.
  assert.equal((await l.repond({ question: 'il a 8 mois', fil: [tour(un)] })).sujet, 'Plaques qui grattent aux plis des coudes chez un bébé, il a 8 mois, quel traitement ?');
  // Un autre patient, ou une première phrase : rien à relier. Après une maladie nommée, l'alerte cite la question d'avant.
  assert.equal((await l.repond({ question: 'autre patient, hypotension', fil: [tour(un)] })).avant, '');
  assert.equal((await l.repond({ question: 'hypotension' })).avant, '');
  assert.equal((await l.repond({ question: 'hypotension', fil: [tour(await l.repond({ question: 'traitement du psoriasis' }))] })).avant, 'Traitement du psoriasis');
  assert.equal(sansDemande('quel traitement pour des plaques qui grattent chez un bébé ?'), 'Des plaques qui grattent chez un bébé');
  assert.equal(sansDemande('combien de temps ?'), 'combien de temps');
});

test('patient décrit : les fiches s’affichent aussi sous une alerte des règles', async () => {
  const vus = [];
  const l = (panne) => new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: faux((c) => {
    if (panne) throw new Error('panne');
    vus.push(c.messages[0].content);
    if (c.system.startsWith('Tu réécris')) return { recherche: 'érosions buccales, bulles flasques', partie: '' };
    if (c.system.includes('Voici des extraits')) return { fiches: [Number(c.messages[0].content.match(/(\d+)\. \[Pemphigus\]/)[1])], grave: 0 };
    return { pistes: [{ nom: 'pemphigus vulgaire', fiche: Number(c.messages[0].content.match(/(\d+)\. Pemphigus\n/)[1]) }], grave: 0 };
  }) });
  const question = 'homme 58 ans, érosions de la bouche depuis 3 mois puis bulles flasques du tronc';
  const r = await l(false).repond({ question });
  assert.equal(r.voie, 'urgence');
  assert.equal(r.urgence.source, 'regles');
  assert.equal(r.pistes.fiches[0].fiche, 'pemphigus');
  assert.ok(vus.length && vus.every((m) => !/58 ans/.test(m)));
  // L'alerte ne dépend jamais du modèle ; un signe seul ne demande aucune fiche.
  assert.equal((await l(true).repond({ question })).voie, 'urgence');
  vus.length = 0;
  assert.equal((await l(false).repond({ question: 'TA 7/4' })).voie, 'urgence');
  assert.equal(vus.length, 0);
});

test('patient décrit : le modèle relit les fiches avant de les classer', async () => {
  const vus = [];
  const avec = (relue) => new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: faux((c) => {
    const m = c.messages[0].content;
    if (c.system.startsWith('Tu relis')) return { urgence: false, signes: [], nom: '' };
    if (c.system.startsWith('Tu réécris')) return { recherche: 'recul de la lisière frontotemporale', partie: '' };
    if (c.system.includes('Voici des extraits')) { vus.push(m); if (!relue) throw new Error('panne'); return { fiches: [Number(m.match(/(\d+)\. \[Alopécie frontale fibrosante\]/)[1])], grave: 0 }; }
    if (c.system.startsWith('Un professionnel')) return { pistes: [{ nom: 'pelade', fiche: Number(m.match(/(\d+)\. Alopécie areata/)[1]) }, { nom: 'pseudopelade de Brocq', fiche: 0 }], grave: 0 };
    return { genre: 'cas', choix: [0, 0, 0], sur: true };
  }) });
  const question = 'alopécie femme 61 ans avec bordure frontale';
  const r = await avec(true).repond({ question });
  // La recherche a ajouté la fiche que le modèle n'avait pas nommée ; il l'a gardée après lecture.
  // Et la pelade, qu'il avait nommée de mémoire puis écartée, reste proposée après.
  assert.deepEqual(r.pistes.fiches.map((p) => p.fiche), ['alopecie-frontale-fibrosante', 'alopecie-areata']);
  assert.deepEqual(r.pistes.sansFiche, ['pseudopelade de Brocq']);
  assert.match(vus[0], /lisière frontotemporale/); // le contenu des fiches, pas seulement leur titre
  assert.ok(!/61 ans/.test(vus[0]));
  // En panne, les premières idées du modèle restent.
  assert.deepEqual((await avec(false).repond({ question })).pistes.fiches.map((p) => p.fiche), ['alopecie-areata']);
});

test('patient décrit : une alerte du modèle reste en premier et ne cache pas les fiches', async () => {
  const l = new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: faux((c) => {
    if (c.system.startsWith('Tu relis')) return { urgence: true, signes: ['bulles tendues'], nom: 'bulles tendues étendues' };
    if (c.system.startsWith('Tu réécris')) return { recherche: 'x', partie: '' };
    if (c.system.startsWith('Un professionnel')) return { pistes: [{ nom: 'pemphigoïde bulleuse', fiche: Number(c.messages[0].content.match(/(\d+)\. Pemphigoïde bulleuse/)[1]) }], grave: 1 };
    return { genre: 'cas', choix: [0, 0, 0], sur: true };
  }) });
  const r = await l.repond({ question: 'bulles tendues chez une personne âgée qui se gratte' });
  assert.equal(r.voie, 'urgence');
  assert.equal(r.urgence.nom, 'bulles tendues étendues');
  assert.deepEqual(r.pistes.fiches.map((p) => p.fiche), ['pemphigoide-bulleuse']);
  assert.equal((await l.repond({ question: 'marbrures genoux' })).pistes ?? null, null); // deux mots : l'alerte seule
});

test('urgences : un nom de maladie ou de médicament n’alerte pas parce qu’il contient un signe', () => {
  // Thomas, 28/12/2026 : « Graham-Little-Piccardi-Lassueur » était lu « sueur », avec appel au SAMU.
  const l = new Lupus(donnees, { essai: true });
  const noms = ['Graham-Little-Piccardi-Lassueur', ...l.reperage.maladies.keys(), ...donnees.doses.map((d) => d.molecule)];
  const alertes = [...new Set(noms.filter((n) => lireUrgence(n)))];
  assert.deepEqual(alertes.filter((n) => !/^(anaphylaxie|erythrodermie|exanthemes et erythrodermies)$/.test(n)), []);
  assert.ok(lireUrgence('sueurs froides'));
});

test('nettoyage : « Dose MTX » n’est pas un nom, « Lucie MARTIN » en est un', () => {
  for (const q of ['Dose MTX psoriasis', 'Score EASI ou SCORAD', 'Bilan NFS', 'Test VIH', 'Critère ACR lupus', 'Angine SGA', 'Classification CTCAE', 'Psoriasis PASI 12']) {
    assert.equal(nettoie(q).t, q);
    assert.equal(nettoie(nettoie(q).t).t, q);
  }
  for (const q of ['Lucie MARTIN gale', 'Gale chez Paul DURAND', 'Zoé LEROY psoriasis', 'Patient MARTIN eczéma']) assert.doesNotMatch(nettoie(q).t, /MARTIN|DURAND|LEROY/, q);
});

/* ---------- blocs de signes ---------- */

test('signes : toutes les façons d’écrire la fièvre donnent le même bloc', () => {
  for (const x of ['39', '38,5', '38.7 ce matin', 'T 39', '40 de fièvre', 'frissons', 'hyperthermie', 'fébrile', 'fébricule', 'pyrexie', 'il grelotte']) {
    const u = lireUrgence(`purpura des jambes, ${x}`);
    assert.equal(u?.nom, 'Purpura fulminans', x);
    assert.ok(u.signes.some((s) => /fièvre/i.test(s)), `${x} : ${u.signes}`);
    assert.ok(signesLus(`purpura, ${x}`).some((s) => s.id === 'fievre'), x);
  }
  for (const x of ['afébrile', 'apyrétique', 'apyrexie', 'pas de fièvre', '37,2', 'sans frissons', '39 ans']) {
    assert.equal(lireUrgence(`purpura des jambes, ${x}`), null, x);
    assert.ok(!signesLus(`purpura, ${x}`).some((s) => s.id === 'fievre'), x);
  }
  for (const q of ['homme, 39, purpura', 'isotrétinoïne, 40 mg', 'PASI 39', 'bouton de fièvre', 'fièvre méditerranéenne familiale', 'enceinte de 39 SA']) assert.ok(!signesLus(q).some((s) => s.id === 'fievre'), q);
});

test('signes : chaque règle d’urgence cite des blocs qui existent, et une négation compte', () => {
  assert.throws(() => un('fievreux'));
  assert.ok(signesLus('TA 7/4').some((s) => s.id === 'hypotension'));
  assert.ok(!signesLus('pas d’hypotension').some((s) => s.id === 'hypotension'));
  assert.equal(lireUrgence('greffé rénal, 39')?.nom, 'Fièvre chez un patient immunodéprimé');
});

test('alerte du modèle : elle bloque pour un patient décrit, et s’affiche au-dessus de la réponse pour une question', async () => {
  const f = (genre) => faux((c) => {
    if (c.system.startsWith('Tu relis')) return { urgence: true, signes: ['enceinte'], nom: 'Zona chez une femme enceinte' };
    if (c.system.startsWith('Tu accueilles')) return { lien: 'question', complet: 'Quel antiviral dans le zona ophtalmique' };
    if (c.system.startsWith('Tu réécris')) return { recherche: 'x', partie: '' };
    return { genre, choix: [genre === 'question' ? 1 : 0, 0, 0], sur: true };
  });
  const l = (genre) => new Lupus(donnees, { essai: true, modele: CLAUDE, fetch: f(genre) });
  const dose = await l('question').repond({ question: 'aciclovir iv femme enceinte zona' });
  assert.equal(dose.voie, 'dose');
  assert.equal(dose.vigilance.nom, 'Zona chez une femme enceinte');
  assert.equal((await l('cas').repond({ question: 'bulles du ventre depuis hier, il se gratte' })).voie, 'urgence');
  // Une question de suite sans signe nouveau n'alerte pas ; un signe nouveau, si.
  const tours = [{ sujet: 'Zona ophtalmique', voie: 'fiche', montre: '', patient: '', alerte: null }];
  const suite = await l('question').repond({ question: 'quel antiviral ?', fil: tours });
  assert.equal(suite.vigilance, undefined);
  assert.notEqual(suite.voie, 'urgence');
  assert.ok((await l('question').repond({ question: 'et avec des cloques sur le nez ?', fil: tours })).vigilance);
  // L'alerte douce ne revient pas en rappel à chaque réponse.
  const apres = await l('question').repond({ question: 'quel antiviral ?', fil: [{ ...tours[0], alerte: { n: 'Zona ophtalmique', s: [], douce: true } }] });
  assert.equal(apres.rappel, null);
});

/* ---------- listes proposées par Haiku : ne doivent pas régresser ---------- */

const listes = JSON.parse(readFileSync(new URL('./donnees/signes.json', import.meta.url), 'utf8'));
const memeBloc = { ganglions: ['ganglions', 'organe'], foie: ['foie', 'organe'] };

test('signes : au moins 93 % des façons d’écrire reconnues, 12 % des pièges au plus', () => {
  const lu = (bloc) => (q) => signesLus(q).some((s) => (memeBloc[bloc] ?? [bloc]).includes(s.id));
  const compte = (cle) => Object.entries(listes[cle]).reduce(([a, b], [bloc, l]) => [a + l.filter(lu(bloc)).length, b + l.length], [0, 0]);
  const [vus, tous] = compte('variantes');
  const [pris, pieges] = compte('pieges');
  assert.ok(vus / tous >= 0.93, `${vus} sur ${tous}`);
  assert.ok(pris / pieges <= 0.12, `${pris} sur ${pieges}`);
});

test('signes : toutes les phrases graves alertent, aucune phrase banale', () => {
  assert.deepEqual(listes.graves.filter((q) => !lireUrgence(nettoie(q).t)), []);
  assert.deepEqual(listes.banales.filter((q) => lireUrgence(nettoie(q).t)), []);
});

test('signes : passé, nié ou voisin, un mot ne compte pas', () => {
  for (const q of ['peau qui tire', 'sueurs des mains', 'ancien purpura', 'purpura guéri', 'antécédent de choc septique', 'ne saigne plus', 'décollement de rétine', 'vésicule biliaire']) assert.equal(lireUrgence(q), null, q);
  assert.equal(lireUrgence('tache qui ne s’efface pas à la pression, 39')?.nom, 'Purpura fulminans'); // « pression » n'est pas une tension
  assert.ok(!signesLus('angioedème bradykinique').some((s) => s.id === 'bradycardie'));
  assert.ok(!signesLus('tachyphylaxie aux dermocorticoïdes').some((s) => s.id === 'tachycardie'));
});
