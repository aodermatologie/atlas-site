// Transforme le Markdown d'une fiche :
// 1. « > [!ALERTE] … », « > [!PRECAUTION] … », « > [!RETENIR] … » deviennent les trois encadrés du design system ;
// 2. chaque titre « ## Titre | sous-titre » ouvre une section repliable, fermée par défaut (<details>) ;
// 3. une ligne « [[photos]] » marque l'endroit où la page insère les photos de la pathologie
//    (le nombre de photos s'ajoute au sous-titre de la section : « Lésions… · 3 photos »).
const ENCADRES = {
  ALERTE: ['alerte', 'Signe d’alerte'],
  PRECAUTION: ['precaution', 'Précaution'],
  RETENIR: ['retenir', 'À retenir'],
};

const el = (tagName, properties, children = []) => ({ type: 'element', tagName, properties, children });
const txt = (value) => ({ type: 'text', value });

const CHEVRON = el('svg', { className: ['aod-section__chevron'], width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', ariaHidden: 'true' },
  [el('path', { d: 'm6 9 6 6 6-6' })]);

function texte(node) {
  if (node.type === 'text') return node.value;
  return (node.children ?? []).map(texte).join('');
}

function encadre(node) {
  if (node.type !== 'element' || node.tagName !== 'blockquote') return node;
  const enfants = node.children.filter((c) => !(c.type === 'text' && !c.value.trim()));
  const premier = enfants[0];
  if (!premier || premier.tagName !== 'p') return node;
  const debut = premier.children[0];
  const m = debut?.type === 'text' && debut.value.match(/^\s*\[!(ALERTE|PRECAUTION|RETENIR)\]\s*/);
  if (!m) return node;
  const [type, etiquette] = ENCADRES[m[1]];
  debut.value = debut.value.slice(m[0].length);
  if (!texte(premier).trim()) enfants.shift();
  return el('div', { className: ['aod-encadre', `aod-encadre--${type}`], role: type === 'alerte' ? 'note' : undefined }, [
    el('span', { className: ['aod-encadre__etiquette'] }, [txt(etiquette)]),
    el('div', { className: ['aod-encadre__corps'] }, enfants),
  ]);
}

export const MARQUEUR_PHOTOS = '[[photos]]';

function estMarqueurPhotos(node) {
  return node.type === 'element' && node.tagName === 'p' && texte(node).trim() === MARQUEUR_PHOTOS;
}

function marquerPhotos(section) {
  const textes = section.children[0].children[0];
  let sousTitre = textes.children.find((c) => c.properties?.className?.includes('aod-section__sous-titre'));
  if (!sousTitre) {
    sousTitre = el('span', { className: ['aod-section__sous-titre'] }, []);
    textes.children.push(sousTitre);
  }
  sousTitre.children.push(el('span', { dataAodNbPhotos: '' }));
}

// 4. Version courte intégrée à la version détaillée. Un « > [!RESUME] … » placé juste après un titre « ## »
//    résume la section ; placé juste après un titre « ### », il résume ce bloc (un médicament, par exemple).
//    Le sélecteur « Concis | Précis » à côté du titre de la fiche règle toutes les sections d'un coup : en concis,
//    le résumé seul ; en précis, le résumé (encadré « En bref ») puis le texte complet (data-niveau sur la section
//    ou le bloc). Une section sans résumé s'affiche en entier dans les deux cas.
const RESUME = /^\s*\[!RESUME\]\s*/;

// 6. La version concise n'affiche aucun numéro de référence (« [1, 2] », « [5-7] »), avec l'espace qui le précède :
//    ils sont retirés des résumés ; dans le reste du texte visible en concis (« L'essentiel », une section sans
//    résumé), ils sont placés dans « .aod-ref », que la page masque en concis. Le texte complet les garde.
const RENVOI = /\s*\[\d+(?:\s*[,–-]\s*\d+)*\]/g;

function retirerRenvois(node) {
  if (node.type === 'text') node.value = node.value.replace(RENVOI, '');
  else (node.children ?? []).forEach(retirerRenvois);
}

function marquerRenvois(node) {
  // Le détail d'une section ou d'un bloc n'est jamais affiché en concis : rien à y masquer.
  if (!node.children || node.tagName === 'svg' || node.properties?.className?.includes('aod-detail')) return;
  node.children = node.children.flatMap((enfant) => {
    if (enfant.type !== 'text') {
      marquerRenvois(enfant);
      return [enfant];
    }
    const morceaux = [];
    let fin = 0;
    for (const m of enfant.value.matchAll(RENVOI)) {
      if (m.index > fin) morceaux.push(txt(enfant.value.slice(fin, m.index)));
      morceaux.push(el('span', { className: ['aod-ref'] }, [txt(m[0])]));
      fin = m.index + m[0].length;
    }
    if (!fin) return [enfant];
    if (fin < enfant.value.length) morceaux.push(txt(enfant.value.slice(fin)));
    return morceaux;
  });
}

function estElement(node, tagName) {
  return node?.type === 'element' && (!tagName || node.tagName === tagName);
}

function estVide(node) {
  return node.type === 'text' && !node.value.trim();
}

function prochainElement(liste, depuis) {
  for (let i = depuis; i < liste.length; i++) if (!estVide(liste[i])) return i;
  return -1;
}

function lireResume(node) {
  if (!estElement(node, 'blockquote')) return null;
  const enfants = node.children.filter((c) => !estVide(c));
  const premier = enfants[0];
  const debut = premier?.tagName === 'p' ? premier.children[0] : null;
  if (!(debut?.type === 'text' && RESUME.test(debut.value))) return null;
  debut.value = debut.value.replace(RESUME, '');
  if (!texte(premier).trim()) enfants.shift();
  enfants.forEach(retirerRenvois);
  return el('div', { className: ['aod-resume'] }, [
    el('span', { className: ['aod-resume__etiquette'] }, [txt('En bref')]),
    ...enfants,
  ]);
}

// 5. Boutons de lien :
//    « > [!FICHE] [Méthotrexate](/pathologies/methotrexate) » devient « Voir la fiche Méthotrexate → » ;
//    « > [!ORDONNANCE] [Ordonnance du bilan initial](/ordonnances/…) » devient un bouton avec une icône d'ordonnance.
//    Des boutons qui se suivent sont posés sur une même ligne. Dans un bloc ou une section résumés, ils restent
//    visibles en concis comme en précis (sous le résumé du bloc, ou à leur place dans la section).
const BOUTON_LIEN = /^\s*\[!(FICHE|ORDONNANCE)\]\s*/;
const icone = (classe, d) => el('svg', { className: [classe], width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', ariaHidden: 'true' },
  [el('path', { d })]);
const FLECHE = icone('aod-fiche-liee__fleche', 'M5 12h14M13 6l6 6-6 6');
const FEUILLE = icone('aod-fiche-liee__feuille', 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4');

function boutonLien(node) {
  if (!estElement(node, 'blockquote')) return null;
  const premier = node.children.find((c) => !estVide(c));
  const debut = premier?.tagName === 'p' ? premier.children[0] : null;
  const m = debut?.type === 'text' && debut.value.match(BOUTON_LIEN);
  if (!m) return null;
  const lien = premier.children.find((c) => estElement(c, 'a'));
  if (!lien) return null;
  const nom = texte(lien).trim();
  return m[1] === 'FICHE'
    ? el('a', { className: ['aod-fiche-liee__lien'], href: lien.properties.href }, [txt(`Voir la fiche ${nom}`), FLECHE])
    : el('a', { className: ['aod-fiche-liee__lien', 'aod-fiche-liee__lien--ordonnance'], href: lien.properties.href }, [FEUILLE, txt(nom)]);
}

const estLiens = (node) => estElement(node, 'div') && node.properties?.className?.includes('aod-liens');

// Ajoute le bouton à la rangée de boutons qui précède, ou en commence une.
function poserBouton(liste, bouton) {
  let i = liste.length - 1;
  while (i >= 0 && estVide(liste[i])) i--;
  if (i >= 0 && estLiens(liste[i])) liste[i].children.push(bouton);
  else liste.push(el('div', { className: ['aod-liens'] }, [bouton]));
}

function structurerResumes(section) {
  const contenu = section.children[1].children;
  let i = prochainElement(contenu, 0);
  const resumeSection = i >= 0 ? lireResume(contenu[i]) : null;
  if (resumeSection) i += 1;
  const reste = contenu.slice(resumeSection ? i : 0);

  // Découpe : morceaux de texte de la section, et blocs « ### + résumé » jusqu'au titre « ### » suivant.
  const morceaux = [];
  let bloc = null;
  for (let k = 0; k < reste.length; k++) {
    const n = reste[k];
    if (estElement(n, 'h3')) {
      const j = prochainElement(reste, k + 1);
      const resumeBloc = j >= 0 ? lireResume(reste[j]) : null;
      if (resumeBloc) {
        bloc = { titre: n, resume: resumeBloc, liens: [], detail: [] };
        morceaux.push(bloc);
        k = j;
        continue;
      }
      bloc = null;
    }
    // Les photos restent visibles dans les deux versions : elles ne vont jamais dans un détail repliable.
    if (estElement(n, 'div') && n.properties?.dataAodPhotos !== undefined) {
      morceaux.push({ visible: n });
      bloc = null;
      continue;
    }
    // Les boutons de lien restent visibles aussi : sous le résumé du bloc, ou à leur place dans la section.
    if (estLiens(n)) {
      if (bloc) bloc.liens.push(n);
      else morceaux.push({ visible: n });
      continue;
    }
    if (bloc) bloc.detail.push(n);
    else if (Array.isArray(morceaux.at(-1))) morceaux.at(-1).push(n);
    else morceaux.push([n]);
  }
  if (!resumeSection && !morceaux.some((m) => m.titre)) return;

  const sortie = [];
  const aDuTexte = (noeuds) => noeuds.some((n) => !estVide(n));
  if (resumeSection) {
    if (morceaux.some((m) => Array.isArray(m) && aDuTexte(m))) section.properties.dataNiveau = 'concis';
    sortie.push(resumeSection);
  }
  for (const m of morceaux) {
    if (m.visible) {
      sortie.push(m.visible);
    } else if (Array.isArray(m)) {
      if (!aDuTexte(m)) continue;
      // Sans résumé de section, le texte de la section reste toujours visible.
      if (resumeSection) sortie.push(el('div', { className: ['aod-detail'] }, m));
      else sortie.push(...m);
    } else {
      const detail = aDuTexte(m.detail);
      sortie.push(el('div', { className: ['aod-bloc'], ...(detail ? { dataNiveau: 'concis' } : {}) }, [
        m.titre,
        m.resume,
        ...m.liens,
        ...(detail ? [el('div', { className: ['aod-detail'] }, m.detail)] : []),
      ]));
    }
  }
  section.children[1].children = sortie;
  section.properties.className = [...section.properties.className, 'aod-section--resumee'];
}

export default function rehypeFiche() {
  return (arbre) => {
    const sortie = [];
    let section = null;
    for (const brut of arbre.children) {
      const bouton = boutonLien(brut);
      if (bouton) {
        poserBouton(section ? section.children[1].children : sortie, bouton);
        continue;
      }
      const node = encadre(brut);
      if (node.type === 'element' && node.tagName === 'h2') {
        const [titre, sousTitre] = texte(node).split('|').map((s) => s.trim());
        const id = node.properties?.id;
        const resume = el('summary', { className: ['aod-section__bouton'] }, [
          el('span', { className: ['aod-section__textes'] }, [
            el('h2', { className: ['aod-section__titre'], id }, [txt(titre)]),
            ...(sousTitre ? [el('span', { className: ['aod-section__sous-titre'] }, [txt(sousTitre)])] : []),
          ]),
          CHEVRON,
        ]);
        section = el('details', { className: ['aod-section'] }, [resume, el('div', { className: ['aod-section__contenu'] }, [])]);
        sortie.push(section);
        continue;
      }
      if (estMarqueurPhotos(node)) {
        if (section) marquerPhotos(section);
        (section ? section.children[1].children : sortie).push(el('div', { dataAodPhotos: '' }));
        continue;
      }
      if (section) section.children[1].children.push(node);
      else sortie.push(node);
    }
    for (const n of sortie) if (estElement(n, 'details')) structurerResumes(n);
    if (sortie.some((n) => n.properties?.className?.includes('aod-section--resumee'))) marquerRenvois({ children: sortie });
    arbre.children = sortie;
  };
}
