// Lignes de doses : lesquelles conviennent au patient décrit (âge, rein, grossesse).
import { nu } from './nettoyage.mjs';

/** Une ligne n'est utilisable en accès public que si un médecin l'a validée ou corrigée dans le tableau à relire. */
export const estRelue = (l) => l.decision === 'valide' || l.decision === 'corrige';

/** Accord entre « Pour qui » et la question. Sous 2 : la ligne ne convient pas. */
export function convient(qui, t) {
  const q = nu(qui);
  const age = t.match(/(?<!depuis )(?<!il y a )\b(\d{1,2})(?:-\d{1,2})? ?ans?\b/);
  const n = age ? +age[1] : null;
  const mois = /nourrisson|\d+ mois(?! apres)/.test(t) && !n;
  const enfant = (n !== null && n < 18) || mois || /enfant|\bado|gamin|gosse|fille|garcon|bebe/.test(t);
  const clairance = t.match(/(?:clairance|dfg|clcr)[^\d]{0,12}(\d{1,3})/);
  const reinAtteint = clairance ? +clairance[1] < 60 : /insuffisan\w* renal|dialys/.test(t);
  const enceinte = /encein|grossess/.test(t);

  let s = /renal/.test(q) === reinAtteint ? 2 : -3;
  s += /encein|grossess/.test(q) === enceinte ? 1 : -2;
  if (/adulte/.test(q) && !enfant) s += 1;
  if (/adulte/.test(q) && !/ado/.test(q) && enfant) s -= 4;

  const tranche = q.match(/(\d+)\s*(mois)?\s*a\s*(\d+)\s*ans/);
  const des = q.match(/des (\d+) ans/);
  const ligneEnfant = /enfant|\bans\b|mois/.test(q) && !/^adulte/.test(q) && !/de l'adulte/.test(q);
  if (enfant) {
    if (tranche) {
      const de = tranche[2] ? 0 : +tranche[1];
      if (n !== null) s += n >= de && n <= +tranche[3] ? 5 : -5;
      else if (mois) s += de === 0 ? 5 : -5;
      else s += 1;
    } else if (des && n !== null) s += n >= +des[1] ? 3 : -5;
    else if (ligneEnfant) s += 2;
  } else if (tranche) s -= 4;
  else if (/enfant/.test(q)) s -= 3;
  return s;
}

/** Lignes des médicaments nommés, dans la maladie nommée si elle a des lignes, la plus adaptée d'abord. */
export function lignesPour(doses, molecules, fiches, t) {
  let l = doses.filter((d) => molecules.includes(d.base));
  if (fiches.length) l = l.filter((d) => fiches.includes(d.fiche));
  return l.map((ligne) => ({ ligne, accord: convient(ligne.qui, t) })).sort((a, b) => b.accord - a.accord);
}

/** Pour chaque médicament, les lignes les mieux adaptées, si elles conviennent vraiment. */
export function adaptees(lignes) {
  const max = new Map();
  for (const x of lignes) max.set(x.ligne.base, Math.max(max.get(x.ligne.base) ?? -Infinity, x.accord));
  return lignes.filter((x) => x.accord >= 2 && x.accord === max.get(x.ligne.base));
}
