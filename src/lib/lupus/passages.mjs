// Découpe les fiches détaillées en passages : un par titre « ## » ou « ### ». Le texte affiché vient toujours de la fiche.
// Lancé avant chaque construction du site (scripts/lupus-passages.mjs) : une fiche modifiée est prise en compte au déploiement suivant.
import fs from 'node:fs';
import path from 'node:path';
import GithubSlugger from 'github-slugger';
import { load as lireYaml } from 'js-yaml';

/** Markdown d'une fiche → texte simple, sans appels de référence ni balises. */
export function enTexte(md) {
  return md
    .replace(/<[^>]+>/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\\?\[[\d, \-–]+\\?\]/g, '')
    .replace(/\[!\w+\]|\[\[photos\]\]/g, '')
    .replace(/\s\|[\s|:-]*\|\s/g, ' ; ')
    .replace(/\s*\|\s*/g, ' ; ')
    .replace(/[*>#\\`]|-{3,}/g, ' ')
    .replace(/(^|\n)\s*[-–]\s/g, ' ')
    .replace(/( ;)+/g, ' ;')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,)])/g, '$1')
    .replace(/^[ ;]+|[ ;]+$/g, '');
}

/** @returns {{ entete: any, passages: { h2: string, h3: string, ancre: string, texte: string }[] }} */
export function decoupeFiche(source) {
  const [, tete, corps] = source.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/) ?? [];
  if (tete === undefined) throw new Error('en-tête de fiche introuvable');
  const slugger = new GithubSlugger(); // le même que celui d'Astro : les ancres sont celles de la page
  const passages = [];
  let h2 = '';
  let h3 = '';
  let ancre = '';
  let lignes = [];
  const ranger = () => {
    const texte = enTexte(lignes.join('\n'));
    if (h2 && !h2.startsWith('Référ') && texte.length > 30) passages.push({ h2, h3, ancre, texte });
    lignes = [];
  };
  for (const ligne of corps.split('\n')) {
    const m = ligne.match(/^(#{2,4}) (.*)/);
    if (!m) { lignes.push(ligne); continue; }
    const titre = (m[1].length === 2 ? m[2].split(' | ')[0] : m[2]).replace(/[*_`\\]/g, '').trim();
    const id = slugger.slug(titre);
    if (m[1].length === 4) { lignes.push(titre); continue; }
    ranger();
    if (m[1].length === 2) { h2 = titre; h3 = ''; } else h3 = titre;
    ancre = id;
  }
  ranger();
  return { entete: lireYaml(tete), passages };
}

/** Toutes les fiches détaillées publiées, et les titres des fiches encore à écrire. */
export function lireFiches(racine = process.cwd()) {
  const lire = (dossier) => fs.readdirSync(path.join(racine, 'src/content', dossier)).filter((f) => f.endsWith('.md')).sort()
    .map((f) => ({ id: f.slice(0, -3), ...decoupeFiche(fs.readFileSync(path.join(racine, 'src/content', dossier, f), 'utf8')) }));
  const pro = lire('fiches-pro').filter((f) => (f.entete.statut ?? 'a-rediger') !== 'a-rediger');
  const publiees = new Set(pro.map((f) => f.id));
  const passages = [];
  for (const f of pro) for (const p of f.passages) passages.push({ fiche: f.id, ...p });
  return {
    fiches: Object.fromEntries(pro.map((f) => [f.id, { nom: f.entete.titre, relue: f.entete.statut === 'relue', ...(f.entete.famille === 'traitements' ? { traitement: true } : {}) }])),
    aVenir: Object.fromEntries(lire('fiches').filter((f) => !publiees.has(f.id)).map((f) => [f.id, f.entete.titre])),
    passages,
  };
}
