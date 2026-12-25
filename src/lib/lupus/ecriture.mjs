// Abréviations et fautes d'orthographe : comprendre « PB » et « psoriazis » avant de chercher.
// Le message d'origine n'est jamais modifié : la version lue sert à chercher, et Lupus montre ce qu'il a compris.
import { nu } from './nettoyage.mjs';

/** Écriture simplifiée, « comme ça se prononce » : syphilis, syfilis et siphilis donnent la même clé. */
export function cle(mot) {
  return nu(mot).replace(/[^a-z0-9]/g, '')
    .replace(/ph/g, 'f').replace(/y/g, 'i').replace(/oeil|oeuil|ueil|euille?/g, 'euil').replace(/oe|ae/g, 'e')
    .replace(/cz|cx|xc|cs|ks|x/g, 'x').replace(/sc(?=[ei])|c(?=[ei])|z/g, 's').replace(/qu|ck|k|q/g, 'c').replace(/ch(?=[lr])/g, 'c')
    .replace(/(?<!^)h(?!$)/g, (h, i, s) => (s[i - 1] === 'c' ? 'h' : '')).replace(/^h/, '')
    .replace(/en(?=[tdcs])|em(?=[bp])/g, 'an').replace(/au|eau/g, 'o').replace(/(.)\1+/g, '$1').replace(/(?<=..)(?:es|e|s|t|x)$/, '');
}

/** Lettres à changer, ajouter, ôter ou inverser, au plus `max` (sinon max + 1). */
export function ecart(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let avant = [];
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const q = [i];
    let mini = i;
    for (let j = 1; j <= b.length; j++) {
      q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) q[j] = Math.min(q[j], avant[j - 2] + 1);
      mini = Math.min(mini, q[j]);
    }
    if (mini > max) return max + 1;
    avant = p; p = q;
  }
  return p[b.length];
}

/** Remplace une abréviation, écrite telle quelle, par son sens. */
export const remplace = (texte, ecrit, sens) => texte.replace(new RegExp(`(?<![\\p{L}\\p{N}])${ecrit}(?![\\p{L}\\p{N}])`, 'gu'), sens.split(' (')[0]);

const lettres = (t) => nu(t).match(/[a-z0-9]+/g) ?? [];

export class Ecriture {
  /**
   * @param {{ textes: Iterable<string>, maladies: Iterable<string>, medicaments: Map<string, string>, abreviations: any }} d
   *   medicaments : nom écrit → molécule ; deux noms de la même molécule ne sont pas en concurrence
   */
  constructor({ textes, maladies, medicaments, abreviations }) {
    this.connus = new Map();
    for (const t of textes) for (const m of lettres(t)) this.connus.set(m, (this.connus.get(m) ?? 0) + 1);
    /** mot → { sorte, molecule? } */
    this.cibles = new Map();
    for (const [m, n] of this.connus) if (n >= 8 && m.length >= 5 && !/\d/.test(m)) this.cibles.set(m, { sorte: 'mot' });
    for (const n of maladies) for (const m of lettres(n)) if (m.length >= 4) this.cibles.set(m, { sorte: 'maladie' });
    this.produits = [...medicaments].filter(([n]) => /^[a-z]{5,}$/.test(n));
    for (const [n, molecule] of this.produits) this.cibles.set(n, { sorte: 'medicament', molecule });
    this.parCle = new Map();
    for (const m of this.cibles.keys()) { const c = cle(m); if (!this.parCle.has(c)) this.parCle.set(c, []); this.parCle.get(c).push(m); }
    this.abrege = new Map();
    const { plusieursSens = {}, ...uniques } = abreviations;
    this.plusieurs = new Map(Object.entries(plusieursSens));
    for (const [sorte, liste] of Object.entries(uniques)) for (const [a, v] of Object.entries(liste)) this.abrege.set(a, Array.isArray(v) ? { lu: v[0], maj: v.includes('maj'), seul: v.includes('sans médicament'), sorte } : { lu: v, sorte });
  }

  /** Le mot connu le plus proche, ou null s'il n'y en a pas ou si deux médicaments sont possibles. */
  proche(mot) {
    const c = cle(mot);
    if (c.length < 3) return null;
    const max = c.length >= 9 ? 2 : c.length >= 5 ? 1 : 0;
    let trouves = [];
    let mieux = max + 1;
    for (const [k, noms] of this.parCle) {
      if (k[0] !== c[0] || Math.abs(k.length - c.length) > max) continue;
      const d = k === c ? 0 : ecart(c, k, Math.min(max, mieux));
      if (d > max || d > mieux) continue;
      if (d < mieux) { mieux = d; trouves = []; }
      trouves.push(...noms);
    }
    if (!trouves.length) return null;
    const brut = nu(mot);
    const tri = trouves.map((m) => ({ m, ...this.cibles.get(m), e: ecart(brut, m, 9) })).sort((a, b) => a.e - b.e || (a.sorte === 'mot') - (b.sorte === 'mot') || (this.connus.get(b.m) ?? 0) - (this.connus.get(a.m) ?? 0));
    const [elu] = tri;
    if (elu.sorte === 'mot' && (mieux > 1 || (mieux === 1 && c.length < 8))) return null;
    return elu.sorte === 'medicament' && !this.certain(brut, elu) ? null : elu;
  }

  /** Un médicament n'est lu malgré une faute que s'il est nettement plus proche que tous les autres. */
  certain(brut, { molecule, e, m }) {
    if (e > (m.length >= 10 ? 2 : 1) || brut[0] !== m[0]) return false;
    const marge = e >= 2 ? 2 : 1;
    return !this.produits.some(([n, autre]) => autre !== molecule && ecart(brut, n, e + marge - 1) < e + marge);
  }

  /** « ivermec » → ivermectine, si un seul médicament commence ainsi. `false` : plusieurs, donc ne pas deviner. */
  debut(mot) {
    if (mot.length < 5) return null;
    const p = this.produits.filter(([n]) => n.startsWith(mot));
    if (!p.length) return null;
    return new Set(p.map(([, m]) => m)).size === 1 ? { m: p[0][0], sorte: 'medicament' } : false;
  }

  /**
   * Première abréviation à plusieurs sens (« EP »), en majuscules seulement, ou null. Lupus demande alors lequel.
   * Un sens déjà écrit en toutes lettres, « LP » après un médicament et « DM2 » ne posent pas de question.
   */
  aPreciser(texte) {
    const t = nu(texte);
    let precedent = '';
    for (const [mot] of String(texte).matchAll(/[\p{L}\p{N}]+/gu)) {
      const sens = /^\p{Lu}+$/u.test(mot) ? this.plusieurs.get(mot) : null;
      const medicament = this.cibles.get(precedent)?.sorte === 'medicament';
      precedent = nu(mot);
      if (sens && !(mot === 'LP' && medicament) && !sens.some((x) => t.includes(nu(x).split(' (')[0]))) return { ecrit: mot, sens };
    }
    return null;
  }

  /**
   * @param {string} texte
   * @returns {{ t: string, corrections: { ecrit: string, lu: string }[] }} corrections : ce que Lupus doit montrer
   */
  lit(texte) {
    const corrections = [];
    let precedent = '';
    const t = String(texte).replace(/\b[Ii][Gg] ?[Ii][Vv]\b/g, 'IGIV').replace(/[\p{L}\p{N}]+/gu, (mot) => {
      const m = nu(mot);
      const avant = precedent;
      precedent = m;
      const a = this.abrege.get(m.toUpperCase());
      const majuscules = mot.length > 1 && /^\p{Lu}/u.test(mot) && mot.slice(1) !== mot.slice(1).toLowerCase();
      if (a && (!a.maj || majuscules) && !(a.seul && this.cibles.get(avant)?.sorte === 'medicament')) {
        if (a.sorte !== 'courantes') corrections.push({ ecrit: mot, lu: a.lu });
        return a.lu;
      }
      if (m.length < 4 || /\d/.test(m) || (this.connus.get(m) ?? 0) >= 2 || this.cibles.has(m)) return mot;
      const p = this.debut(m) ?? this.proche(mot); // false : on s'arrête là
      if (!p) return mot;
      if (p.sorte !== 'mot') corrections.push({ ecrit: mot, lu: p.m });
      return p.m;
    });
    return { t, corrections };
  }
}
