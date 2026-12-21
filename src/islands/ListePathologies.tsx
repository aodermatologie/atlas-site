// Barre latérale des pathologies : recherche + liste alphabétique. Pendant une recherche, seules les pathologies
// qui correspondent restent affichées (partie tapée surlignée) ; « × » ou Échap quittent la recherche.
// Sur mobile, la liste est repliée derrière un bouton tant qu'on ne cherche pas.
import * as React from 'react';
import { ChampRecherche, Surligne } from '../kit/Champs';
import { IconeChevronBas } from '../kit/icones';
import { replier } from '../kit/theme';
import type { ElementListe } from '../lib/site';

export default function ListePathologies({ elements, courant }: { elements: ElementListe[]; courant?: string }) {
  const [q, setQ] = React.useState('');
  const [deplie, setDeplie] = React.useState(false);
  const qf = replier(q.trim()).join('');
  const correspond = (e: ElementListe) => !qf || replier(e.titre).join('').includes(qf);
  const n = elements.filter(correspond).length;
  const listeId = React.useId();

  return (
    <>
      <ChampRecherche label="Rechercher dans la bibliothèque" labelVisible={false} placeholder="Psoriasis, méthotrexate…" value={q} onChange={(e) => setQ(e.target.value)}
        onEffacer={() => setQ('')} onKeyDown={(ev) => { if (ev.key === 'Escape') { setQ(''); (ev.target as HTMLInputElement).blur(); } }} />
      {/* Nombre de résultats pendant une recherche seulement (la bibliothèque ne contient pas que des pathologies). */}
      <span className="aod-compteur" aria-live="polite" style={{ fontSize: 13 }}>
        {qf ? (n === 0 ? 'Aucun résultat' : n === 1 ? '1 résultat' : `${n} résultats`) : null}
      </span>
      {!qf && (
        <button type="button" className="aod-btn aod-btn--discret aod-btn--compact aod-bouton-liste" aria-expanded={deplie} aria-controls={listeId}
          onClick={() => setDeplie((d) => !d)} style={{ alignSelf: 'flex-start', textDecoration: 'none' }}>
          {deplie ? 'Masquer la liste' : `Toutes les fiches (${elements.length})`}
          <IconeChevronBas taille={16} style={{ transform: deplie ? 'rotate(180deg)' : undefined }} />
        </button>
      )}
      <ul id={listeId} className={`aod-liste-patho${!qf && !deplie ? ' aod-liste-patho--repliee' : ''}`}>
        {elements.filter(correspond).map((e) => (
          <li key={e.id}>
            {e.href ? (
              <a href={e.href} aria-current={e.id === courant ? 'page' : undefined}><span className="aod-liste-patho__titre"><Surligne texte={e.titre} requete={q} /></span></a>
            ) : (
              <span className="aod-a-venir"><span className="aod-liste-patho__titre"><Surligne texte={e.titre} requete={q} /></span><small>à venir</small></span>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
