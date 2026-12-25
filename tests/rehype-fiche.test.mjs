// npm test : la mise en forme des fiches (sections repliables, encadrés).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import rehypeFiche from '../src/plugins/rehype-fiche.mjs';

const el = (tagName, children = [], properties = {}) => ({ type: 'element', tagName, properties, children });
const t = (value) => ({ type: 'text', value });

test('« ## Titre | sous-titre » devient une section repliable fermée', () => {
  const arbre = { type: 'root', children: [el('p', [t('intro')]), el('h2', [t('Clinique | Lésions')], { id: 'clinique' }), el('p', [t('a')]), el('h2', [t('Traitement')]), el('p', [t('b')])] };
  rehypeFiche()(arbre);
  assert.equal(arbre.children.length, 3);
  const [intro, s1, s2] = arbre.children;
  assert.equal(intro.tagName, 'p');
  assert.equal(s1.tagName, 'details');
  assert.equal(s1.properties.open, undefined, 'fermée par défaut');
  const resume = s1.children[0];
  assert.equal(resume.tagName, 'summary');
  const textes = resume.children[0].children;
  assert.equal(textes[0].tagName, 'h2');
  assert.equal(textes[0].children[0].value, 'Clinique');
  assert.equal(textes[0].properties.id, 'clinique');
  assert.equal(textes[1].children[0].value, 'Lésions');
  assert.equal(s1.children[1].children[0].children[0].value, 'a');
  assert.equal(s2.children[0].children[0].children.length, 1, 'pas de sous-titre');
});

test('« > [!ALERTE] » devient un encadré d’alerte', () => {
  const arbre = { type: 'root', children: [el('blockquote', [t('\n'), el('p', [t('[!ALERTE]\nAcné fulminans.')]), t('\n')])] };
  rehypeFiche()(arbre);
  const e = arbre.children[0];
  assert.equal(e.tagName, 'div');
  assert.deepEqual(e.properties.className, ['aod-encadre', 'aod-encadre--alerte']);
  assert.equal(e.children[0].children[0].value, 'Signe d’alerte');
  assert.equal(e.children[1].children[0].children[0].value, 'Acné fulminans.');
});

test('une citation ordinaire reste une citation', () => {
  const arbre = { type: 'root', children: [el('blockquote', [el('p', [t('Citation.')])])] };
  rehypeFiche()(arbre);
  assert.equal(arbre.children[0].tagName, 'blockquote');
});

test('« [[photos]] » marque l’emplacement des photos et le sous-titre de la section', () => {
  const arbre = { type: 'root', children: [el('h2', [t('Clinique | Lésions')]), el('p', [t('a')]), el('p', [t(' [[photos]] ')]), el('p', [t('b')])] };
  rehypeFiche()(arbre);
  const section = arbre.children[0];
  const contenu = section.children[1].children;
  assert.equal(contenu.length, 3);
  assert.equal(contenu[1].tagName, 'div');
  assert.equal(contenu[1].properties.dataAodPhotos, '');
  const sousTitre = section.children[0].children[0].children[1];
  assert.equal(sousTitre.children[1].properties.dataAodNbPhotos, '');
});

const resume = (texteResume) => el('blockquote', [t('\n'), el('p', [t(`[!RESUME]\n${texteResume}`)]), t('\n')]);
const classes = (n) => n.properties?.className ?? [];

test('« > [!RESUME] » après un titre de section : résumé, puis détail, sans sélecteur dans la section', () => {
  const arbre = { type: 'root', children: [el('h2', [t('Traitement')]), resume('Méthotrexate en référence.'), el('p', [t('Texte complet.')]), el('ul', [])] };
  rehypeFiche()(arbre);
  const section = arbre.children[0];
  assert.ok(classes(section).includes('aod-section--resumee'));
  assert.equal(section.properties.dataNiveau, 'concis', 'concis par défaut');
  assert.deepEqual(section.children[0].children.map(classes), [['aod-section__textes'], ['aod-section__chevron']], 'ligne du titre inchangée');
  const [r, detail] = section.children[1].children;
  assert.deepEqual(classes(r), ['aod-resume']);
  assert.equal(r.children[0].children[0].value, 'En bref');
  assert.equal(r.children[1].children[0].value, 'Méthotrexate en référence.');
  assert.deepEqual(classes(detail), ['aod-detail']);
  assert.equal(detail.children.length, 2);
});

test('« > [!RESUME] » après un titre « ### » : un bloc avec son propre détail', () => {
  const arbre = { type: 'root', children: [
    el('h2', [t('Systémiques')]), el('p', [t('Intro.')]),
    el('h3', [t('Méthotrexate')]), resume('15 mg par semaine.'), el('p', [t('Détail MTX.')]),
    el('h3', [t('Ciclosporine')]), el('p', [t('Sans résumé.')]),
  ] };
  rehypeFiche()(arbre);
  const contenu = arbre.children[0].children[1].children;
  assert.equal(contenu[0].children[0].value, 'Intro.', 'sans résumé de section, le texte reste visible');
  const bloc = contenu[1];
  assert.deepEqual(classes(bloc), ['aod-bloc']);
  assert.equal(bloc.properties.dataNiveau, 'concis');
  const [titre, r, detail] = bloc.children;
  assert.equal(titre.tagName, 'h3');
  assert.deepEqual(classes(r), ['aod-resume']);
  assert.equal(detail.children[0].children[0].value, 'Détail MTX.');
  assert.equal(contenu[2].tagName, 'h3', 'un « ### » sans résumé ferme le bloc');
  assert.equal(contenu[3].children[0].value, 'Sans résumé.');
});

test('les photos restent visibles dans une section résumée', () => {
  const arbre = { type: 'root', children: [el('h2', [t('Clinique')]), resume('Plaques.'), el('p', [t('a')]), el('p', [t('[[photos]]')]), el('p', [t('b')])] };
  rehypeFiche()(arbre);
  const contenu = arbre.children[0].children[1].children;
  const photos = contenu.find((n) => n.properties?.dataAodPhotos !== undefined);
  assert.ok(photos, 'le marqueur des photos est un enfant direct du contenu de la section');
});

test('un bloc résumé sans texte complet ne change pas de niveau', () => {
  const arbre = { type: 'root', children: [el('h2', [t('Systémiques')]), el('h3', [t('Fumarates')]), resume('Non remboursés.')] };
  rehypeFiche()(arbre);
  const bloc = arbre.children[0].children[1].children[0];
  assert.equal(bloc.children[0].tagName, 'h3');
  assert.equal(bloc.properties.dataNiveau, undefined);
  assert.equal(bloc.children.length, 2);
});

test('une section sans aucun résumé ne change pas', () => {
  const arbre = { type: 'root', children: [el('h2', [t('Références')]), el('ol', [])] };
  rehypeFiche()(arbre);
  assert.equal(arbre.children[0].children[1].children[0].tagName, 'ol');
  assert.ok(!classes(arbre.children[0]).includes('aod-section--resumee'));
});

test('aucun numéro de référence en concis : retiré des résumés, marqué ailleurs, laissé dans le détail', () => {
  const arbre = { type: 'root', children: [
    el('h2', [t('L’essentiel')]), el('ul', [el('li', [t('Une prise par semaine [1, 2] ; jamais avec le cotrimoxazole [5-7].')])]),
    el('h2', [t('Posologie')]), resume('15 mg par semaine\u00a0[1, 3], 20 mg si besoin [4].'), el('p', [t('Texte complet [1, 3].')]),
  ] };
  rehypeFiche()(arbre);
  const [essentiel, posologie] = arbre.children.map((s) => s.children[1].children);
  const morceaux = essentiel[0].children[0].children;
  assert.deepEqual(morceaux.map((n) => n.value ?? n.children[0].value), ['Une prise par semaine', ' [1, 2]', ' ; jamais avec le cotrimoxazole', ' [5-7]', '.']);
  assert.deepEqual(morceaux.map((n) => classes(n)[0]), [undefined, 'aod-ref', undefined, 'aod-ref', undefined]);
  assert.equal(posologie[0].children[1].children[0].value, '15 mg par semaine, 20 mg si besoin.');
  assert.equal(posologie[1].children[0].children[0].value, 'Texte complet [1, 3].');
});

test('une fiche sans résumé garde ses numéros de référence tels quels', () => {
  const arbre = { type: 'root', children: [el('h2', [t('Clinique')]), el('p', [t('Plaques [1].')])] };
  rehypeFiche()(arbre);
  assert.equal(arbre.children[0].children[1].children[0].children[0].value, 'Plaques [1].');
});

test('« > [!FICHE] » et « > [!ORDONNANCE] » : boutons sur une même ligne, visibles sous le résumé du bloc', () => {
  const lien = (type, nom, href) => el('blockquote', [t('\n'), el('p', [t(`[!${type}] `), { type: 'element', tagName: 'a', properties: { href }, children: [t(nom)] }]), t('\n')]);
  const arbre = { type: 'root', children: [
    el('h2', [t('Systémiques')]),
    el('h3', [t('Méthotrexate')]), resume('15 mg par semaine.'),
    lien('FICHE', 'Méthotrexate', '/pathologies/methotrexate'), t('\n'), lien('ORDONNANCE', 'Ordonnances', '/ordonnances/#methotrexate'),
    el('p', [t('Détail MTX.')]),
    el('h2', [t('Autre')]), lien('FICHE', 'Méthotrexate', '/pathologies/methotrexate'),
  ] };
  rehypeFiche()(arbre);
  const [titre, r, liens, detail] = arbre.children[0].children[1].children[0].children;
  assert.equal(titre.tagName, 'h3');
  assert.deepEqual(classes(r), ['aod-resume']);
  assert.deepEqual(classes(liens), ['aod-liens'], 'hors du détail repliable');
  assert.equal(liens.children.length, 2, 'deux boutons qui se suivent : une seule rangée');
  const [fiche, ordo] = liens.children;
  assert.equal(fiche.properties.href, '/pathologies/methotrexate');
  assert.equal(fiche.children[0].value, 'Voir la fiche Méthotrexate');
  assert.deepEqual(classes(ordo), ['aod-fiche-liee__lien', 'aod-fiche-liee__lien--ordonnance']);
  assert.equal(ordo.children[1].value, 'Ordonnances');
  assert.deepEqual(classes(detail), ['aod-detail']);
  assert.deepEqual(detail.children.filter((n) => n.type === 'element').map((n) => n.tagName), ['p']);
  const seul = arbre.children[1].children[1].children[0];
  assert.deepEqual(classes(seul), ['aod-liens'], 'aussi dans une section sans résumé');
});
