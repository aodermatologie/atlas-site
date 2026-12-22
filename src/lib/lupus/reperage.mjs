// Repère les maladies et les médicaments nommés, marques, abréviations et fautes de frappe comprises.
import { nu } from './nettoyage.mjs';

/** Texte prêt pour la comparaison avec les listes : sans accents, sans ponctuation, sans « l' » ni « d' ». */
export const jetons = (t) => nu(t).replace(/(^| )(?:[ldnsjmtc]|qu)'/g, '$1').replace(/[?!;:()«»"/]/g, ' ').replace(/[,.](?!\d)/g, ' ').replace(/\s+/g, ' ').trim();

function distance(a, b) {
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const q = [i];
    for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0));
    p = q;
  }
  return p[b.length];
}

/** Une liste de noms, du plus long au plus court : « acide folique » passe avant « acide ». */
class Lexique {
  constructor(noms) { this.noms = [...noms].sort((a, b) => b.length - a.length); }

  exacts(t) {
    let reste = ` ${t} `;
    const vus = [];
    for (const n of this.noms) if (reste.includes(` ${n} `)) { vus.push(n); reste = reste.replace(` ${n} `, '  '); }
    return vus;
  }

  /** Mot à une ou deux lettres près. `tolerance(longueur du mot)` donne l'écart accepté. */
  proche(t, tolerance) {
    const vus = [];
    for (const mot of t.split(' ')) {
      if (mot.length < 7) continue;
      const max = tolerance(mot.length);
      let meilleur = null;
      let ecart = max + 1;
      for (const n of this.noms) {
        if (n.length < 7 || n[0] !== mot[0] || n.includes(' ') || Math.abs(n.length - mot.length) > max) continue;
        const d = distance(mot, n);
        if (d < ecart) { ecart = d; meilleur = n; }
      }
      if (meilleur) vus.push(meilleur);
    }
    return vus;
  }
}

export class Reperage {
  /** @param {{ fiches: Record<string, { nom: string }>, aVenir: Record<string, string>, alias: Record<string, string[]>, medicaments: { tableau: Record<string, string[]>, autres: Record<string, string> } }} d */
  constructor({ fiches, aVenir, alias, medicaments }) {
    this.fiches = fiches;
    this.maladies = new Map();
    for (const [id, titre] of Object.entries(aVenir)) this.maladies.set(jetons(titre), [id]);
    for (const [id, { nom }] of Object.entries(fiches)) this.maladies.set(jetons(nom), [id]);
    for (const [a, ids] of Object.entries(alias)) this.maladies.set(a, ids);
    this.tableau = medicaments.tableau;
    this.autres = medicaments.autres;
    this.lexMaladies = new Lexique(this.maladies.keys());
    this.lexMedicaments = new Lexique(Object.keys(this.tableau));
    this.lexAutres = new Lexique(Object.keys(this.autres));
  }

  /** `noms` : maladies reconnues ; `fiches` : celles qui ont une fiche publiée. */
  maladiesDe(j) {
    const exacts = this.lexMaladies.exacts(j);
    const noms = exacts.length ? exacts : this.lexMaladies.proche(j, () => 1).slice(0, 1);
    return { noms, fiches: [...new Set(noms.flatMap((n) => this.maladies.get(n)))].filter((id) => this.fiches[id]) };
  }

  /** Molécules du tableau de doses nommées dans la question. */
  moleculesDe(j) {
    const exacts = this.lexMedicaments.exacts(j);
    const noms = exacts.length ? exacts : this.lexMedicaments.proche(j, (l) => (l >= 9 ? 2 : 1));
    return [...new Set(noms.flatMap((n) => this.tableau[n]))];
  }

  /** Médicament connu, mais absent du tableau de doses. */
  autreMedicament(j) {
    const n = this.lexAutres.exacts(j)[0];
    return n ? { ecrit: n, molecule: this.autres[n] } : null;
  }
}
