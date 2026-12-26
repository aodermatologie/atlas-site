// npm run lupus:blocs  — contrôle les mots de src/lib/lupus/donnees/mots-signes.mjs.
// npm run lupus:blocs -- propositions.json  — trie des mots proposés (par Haiku, par un service) : { "fievre": ["…"], … }
//   garde ceux que Lupus ne connaît pas encore, qui ne nomment pas un autre signe et ne prennent aucune phrase banale.
import { readFileSync } from 'node:fs';
import { MOTS } from '../src/lib/lupus/donnees/mots-signes.mjs';
import { enRegle, SIGNES } from '../src/lib/lupus/signes.mjs';
import { nu } from '../src/lib/lupus/nettoyage.mjs';
import { lireUrgence, present, signesLus } from '../src/lib/lupus/urgences.mjs';

const essais = JSON.parse(readFileSync(new URL('../tests/donnees/signes.json', import.meta.url), 'utf8'));
const prend = (mot, phrase) => Boolean(present(nu(phrase), new RegExp(enRegle(mot))));
// Un piège de son propre bloc, pris à cause de ce mot. Les autres phrases banales ne comptent que si elles alertent (voir plus bas).
const piegesPris = (bloc, mot) => (essais.pieges[bloc] ?? []).filter((p) => prend(mot, p));

const fichier = process.argv[2];
let mauvais = 0;
if (!fichier) {
  for (const [bloc, mots] of Object.entries(MOTS)) for (const mot of mots) {
    const pris = piegesPris(bloc, mot);
    if (pris.length) { mauvais++; console.log(`✗ ${bloc} : « ${mot} » prend « ${pris[0]} »`); }
  }
  const alertes = essais.banales.filter((p) => lireUrgence(p));
  for (const p of alertes) { mauvais++; console.log(`✗ alerte à tort : « ${p} »`); }
  console.log(`${Object.values(MOTS).flat().length} mots contrôlés, ${mauvais} à revoir.`);
  process.exitCode = mauvais ? 1 : 0;
} else {
  const garde = {};
  for (const [bloc, mots] of Object.entries(JSON.parse(readFileSync(fichier, 'utf8')))) {
    if (!SIGNES[bloc]) { console.log(`bloc inconnu : ${bloc}`); continue; }
    for (const mot of mots) {
      const lus = signesLus(mot).map((s) => s.id);
      const pris = piegesPris(bloc, mot);
      const pourquoi = lus.includes(bloc) ? 'déjà reconnu' : pris.length ? `prend « ${pris[0]} »` : lus.length ? `déjà lu comme ${SIGNES[lus[0]].nom}` : nu(mot).length < 4 ? 'trop court' : '';
      if (pourquoi) console.log(`– ${bloc} : « ${mot} », ${pourquoi}`);
      else (garde[bloc] ??= []).push(mot);
    }
  }
  console.log(`\nÀ relire par un médecin avant de les ajouter :\n${JSON.stringify(garde, null, 2)}`);
}
