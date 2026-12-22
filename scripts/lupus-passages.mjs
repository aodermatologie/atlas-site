// Prépare les passages de fiches pour Lupus. Lancé tout seul avant `npm run build` et `npm run dev`.
import fs from 'node:fs';
import { lireFiches } from '../src/lib/lupus/passages.mjs';

const d = lireFiches();
fs.writeFileSync('src/lib/lupus/donnees/passages.json', JSON.stringify(d));
console.log(`Lupus : ${d.passages.length} passages de ${Object.keys(d.fiches).length} fiches`);
