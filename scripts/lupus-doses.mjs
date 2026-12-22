// Reporte dans le site les décisions prises dans le tableau « Posologies Lupus à relire ».
//   npm run lupus:doses -- posologies.csv
// Dans le tableau : télécharger la feuille « Posologies » au format CSV.
// Colonne Décision : « Valider » garde la dose, « Corriger » prend la colonne Correction. Toute autre ligne reste invisible en accès public.
import fs from 'node:fs';

const FICHIER = 'src/lib/lupus/donnees/doses.json';

export function lireCsv(texte) {
  const s = texte.replace(/^\uFEFF/, '');
  const sep = (s.split('\n')[0].match(/;/g)?.length ?? 0) > (s.split('\n')[0].match(/,/g)?.length ?? 0) ? ';' : ',';
  const lignes = [[]];
  let champ = '';
  let guillemets = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (guillemets) {
      if (c === '"' && s[i + 1] === '"') { champ += '"'; i++; } else if (c === '"') guillemets = false; else champ += c;
    } else if (c === '"') guillemets = true;
    else if (c === sep) { lignes.at(-1).push(champ); champ = ''; } else if (c === '\n') { lignes.at(-1).push(champ.replace(/\r$/, '')); champ = ''; lignes.push([]); } else champ += c;
  }
  lignes.at(-1).push(champ);
  const [tete, ...reste] = lignes.filter((l) => l.some((x) => x.trim()));
  return reste.map((l) => Object.fromEntries(tete.map((t, i) => [t.trim(), (l[i] ?? '').trim()])));
}

const cle = (...x) => x.map((y) => y.toLowerCase().normalize('NFC').replace(/\s+/g, ' ').trim()).join('|');

/** Rend les lignes mises à jour, et ce qui demande une vérification. */
export function reporter(doses, tableau) {
  const alertes = [];
  const parCle = new Map(tableau.map((r) => [cle(r['Molécule'] ?? '', r.Maladie ?? '', r['Pour qui'] ?? ''), r]));
  const lignes = doses.map((d) => {
    const nom = `${d.molecule}, ${d.maladie}, ${d.qui}`;
    const r = parCle.get(cle(d.molecule, d.maladie, d.qui));
    if (!r) { alertes.push(`absente du tableau : ${nom}`); return { ...d, decision: 'a-relire' }; }
    parCle.delete(cle(d.molecule, d.maladie, d.qui));
    const decision = (r['Décision'] ?? '').toLowerCase();
    if (/^valid/.test(decision)) {
      const dose = r['Posologie de la fiche'];
      if (!dose) { alertes.push(`validée mais sans dose : ${nom}`); return { ...d, decision: 'a-relire' }; }
      return { ...d, dose, decision: 'valide' };
    }
    if (/^corrig/.test(decision)) {
      if (!r.Correction) { alertes.push(`à corriger, mais la correction est vide : ${nom}`); return { ...d, decision: 'a-relire' }; }
      return { ...d, dose: r.Correction, note: '', decision: 'corrige' };
    }
    return { ...d, decision: 'a-relire' };
  });
  for (const r of parCle.values()) alertes.push(`dans le tableau, mais inconnue du site : ${r['Molécule']}, ${r.Maladie}, ${r['Pour qui']}`);
  return { lignes, alertes };
}

if (process.argv[1]?.endsWith('lupus-doses.mjs')) {
  const chemin = process.argv[2];
  if (!chemin) { console.error('Indiquez le fichier CSV : npm run lupus:doses -- posologies.csv'); process.exit(1); }
  const { lignes, alertes } = reporter(JSON.parse(fs.readFileSync(FICHIER, 'utf8')), lireCsv(fs.readFileSync(chemin, 'utf8')));
  fs.writeFileSync(FICHIER, `[\n${lignes.map((l) => `  ${JSON.stringify(l)}`).join(',\n')}\n]\n`);
  const n = (d) => lignes.filter((l) => l.decision === d).length;
  console.log(`${n('valide')} validées, ${n('corrige')} corrigées, ${n('a-relire')} à relire (invisibles en accès public).`);
  for (const a of alertes) console.log(`À vérifier : ${a}`);
}
