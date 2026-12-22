// Recherche : mots-clés (BM25, ici) et sens (Qwen, service séparé), fusionnés par rang. 15 candidats au plus.
import { nu } from './nettoyage.mjs';

const MOTS_VIDES = new Set('le la les un une des du de et ou au aux dans sur pour par avec est ce que qui quoi quel quelle quels quelles je on il faut comment combien quand pas son sa ses en ne se sont'.split(' '));
export const mots = (t) => (nu(t).match(/[a-z0-9]+/g) ?? []).filter((m) => m.length > 1).map((m) => m.slice(0, 7)).filter((m) => !MOTS_VIDES.has(m));

export const NB_CANDIDATS = 15;
const MAX_LIGNES = 11;

export class MotsCles {
  /** @param {{ titre: string, texte: string }[]} documents */
  constructor(documents) {
    this.n = documents.length;
    this.index = new Map();
    this.longueurs = new Float32Array(this.n);
    documents.forEach((d, i) => {
      const titre = mots(d.titre);
      const tous = [...titre, ...titre, ...titre, ...mots(d.texte)];
      const freq = new Map();
      for (const m of tous) freq.set(m, (freq.get(m) ?? 0) + 1);
      for (const [m, f] of freq) { if (!this.index.has(m)) this.index.set(m, new Map()); this.index.get(m).set(i, f); }
      this.longueurs[i] = tous.length;
    });
    this.moyenne = this.longueurs.reduce((a, b) => a + b, 0) / (this.n || 1);
  }

  poids(mot) { const df = this.index.get(mot)?.size ?? 0; return Math.log(1 + (this.n - df + 0.5) / (df + 0.5)); }

  scores(question) {
    const s = new Float32Array(this.n);
    for (const m of new Set(mots(question))) {
      const idf = this.poids(m);
      for (const [i, f] of this.index.get(m) ?? []) s[i] += (idf * f * 2.5) / (f + 1.5 * (0.25 + (0.75 * this.longueurs[i]) / this.moyenne));
    }
    return s;
  }

  /** Part des mots importants de la question présents dans le document i, de 0 à 1. */
  couverture(question, i) {
    let total = 0;
    let vus = 0;
    for (const m of new Set(mots(question))) { const p = this.poids(m); total += p; if (this.index.get(m)?.has(i)) vus += p; }
    return total ? vus / total : 0;
  }
}

function rangs(scores) {
  const r = new Int32Array(scores.length);
  [...scores.keys()].sort((a, b) => scores[b] - scores[a]).forEach((i, rang) => { r[i] = rang; });
  return r;
}

/** Fusion par rang réciproque. `sens` peut manquer : la recherche continue par mots-clés seuls. */
export function fusionne(parMots, sens) {
  const a = rangs(parMots);
  const b = sens ? rangs(sens) : null;
  return Float32Array.from(parMots, (x, i) => (x > 0 || b ? 1 / (20 + a[i]) : 0) + (b ? 1 / (20 + b[i]) : 0));
}

/**
 * Choisit les candidats. `fiches` : fiches des maladies nommées, toujours en tête.
 * `verrou` : lignes de doses autorisées. null si aucun médicament n'est nommé (une ligne peut alors sortir par la recherche) ;
 * sinon, toutes ces lignes entrent et aucune ligne d'un autre médicament ne passe.
 * @param {{ type: 'passage' | 'dose', fiche: string }[]} documents
 */
export function candidats(documents, score, { fiches = [], verrou = null } = {}, k = NB_CANDIDATS) {
  const note = (i) => score[i] + (fiches.includes(documents[i].fiche) ? 10 : 0);
  const ordre = [...documents.keys()].filter((i) => note(i) > 0).sort((a, b) => note(b) - note(a));
  if (verrou === null) return ordre.slice(0, k);
  const lignes = [...verrou].sort((a, b) => note(b) - note(a)).slice(0, MAX_LIGNES);
  return [...lignes, ...ordre.filter((i) => documents[i].type === 'passage').slice(0, k - lignes.length)];
}
