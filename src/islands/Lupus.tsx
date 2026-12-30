// Lupus : l'accueil, puis une discussion dès la première question.
// Le navigateur nettoie le message et cherche une urgence AVANT tout envoi ; le serveur refait les deux.
// Rien n'est conservé : la discussion vit dans cette page et disparaît quand on la quitte.
import * as React from 'react';
import { Bouton, BoutonLien } from '../kit/Boutons';
import { Chargement, Encadre } from '../kit/Contenus';
import { BulleQuestion, CarteSource, ReponseLupus, ZoneDeSaisie, type Source } from '../kit/Conversation';
import { Lupus3D } from '../kit/Lupus';
import { composeContexte } from '../lib/lupus/cas.mjs';
import { nettoie } from '../lib/lupus/nettoyage.mjs';
import { remplace } from '../lib/lupus/ecriture.mjs';
import { CHOC_HORS_PEAU } from '../lib/lupus/chocs.mjs';
import { accroche, alerteDuFil, dejaDit, patientDe, rappelDuFil } from '../lib/lupus/fil.mjs';
import { texteDeFiche } from './lupusFiche';

type Passage = { fiche: string; nom: string; relue: boolean; h2: string; h3: string; ancre: string; extrait: string };
type Ligne = { molecule: string; fiche: string; maladie: string; qui: string; dose: string; note: string; rcp: string; decision: string };
type Ecartee = { n: string; s: string[]; f?: string[]; douce?: boolean };
type Contexte = { cas: boolean; diag: boolean; manque: string[]; questions: string[]; extraits: string[] };
type Cause = { si: string; vu: boolean; fiches: Passage[] };
type Alerte = { nom: string; signes: string[]; source: 'regles' | 'modele'; fiche: Passage | null; manquante: boolean; causes?: Cause[] | null };
type Reponse = {
  voie: 'detresse' | 'urgence' | 'selon' | 'precision' | 'autre' | 'dose' | 'fiche' | 'pistes' | 'situation' | 'contexte' | 'rien' | 'echange';
  patient?: string; titre?: string; montre?: string;
  rappel?: Ecartee | null;
  precision?: { ecrit: string; sens: string[]; urgence: string | null };
  suite: boolean; avant?: string; phrase?: string; propre: string; sujet: string; ote: string[]; doute: [string, string][];
  corrections?: { ecrit: string; lu: string }[];
  reformule?: string;
  urgence?: Alerte;
  /** Doute du modèle sur une question : l'alerte s'affiche au-dessus de la réponse, sans la bloquer. */
  vigilance?: Alerte;
  dose?: { lignes: Ligne[]; autres: Ligne[]; aucune: boolean };
  passages?: Passage[];
  incertain?: boolean;
  situation?: { nom: string; passage: Passage | null };
  /** Un patient décrit : les fiches des maladies nommées par le modèle, et les noms qui n'ont pas de fiche. */
  pistes?: { fiches: (Passage & { grave: boolean; precis: string })[]; sansFiche: string[]; soin?: boolean } | null;
  contexte?: Contexte;
  sansFiche?: string | null;
  horsTableau?: { ecrit: string; molecule: string } | null;
  sansLigne?: string[];
  traces?: { recherche: 'sens' | 'mots'; choix: 'modele' | 'regles'; urgences: 'une' | 'deux' };
};
type Tour = { id: number; dit: string; envoi: { question: string; nouveau: boolean; lie?: boolean; ecartees: Ecartee[] }; r?: Reponse; phrase?: string; erreur?: string };

const EXEMPLES = ['mtx pso clairance 45', 'éviction scolaire teigne', 'homme, purpura des jambes et fièvre depuis ce matin', 'nodules du bras depuis 2 mois, il a un chien'];
const VERS = [['Claude', 'https://claude.ai/new'], ['ChatGPT', 'https://chatgpt.com/'], ['Gemini', 'https://gemini.google.com/app']] as const;

/** La réponse arrive en deux lignes : la première phrase de Lupus, puis tout le reste. */
async function lireFlux(r: Response, dit: (phrase: string) => void) {
  const lecteur = r.body!.getReader();
  const code = new TextDecoder();
  let reste = '';
  let derniere: Record<string, unknown> & { erreur?: string } = { erreur: 'indisponible' };
  for (;;) {
    const { done, value } = await lecteur.read();
    reste += code.decode(value, { stream: !done });
    const lignes = reste.split('\n');
    reste = done ? '' : lignes.pop()!;
    for (const l of lignes.filter(Boolean)) {
      const o = JSON.parse(l);
      if (Object.keys(o).length === 1 && o.phrase) dit(o.phrase); else derniere = o;
    }
    if (done) return derniere;
  }
}

/** Devant un choc : les causes dont le patient a un signe d'abord, puis les plus classiques, le reste replié. */
function CausesDeChoc({ causes }: { causes: Cause[] }) {
  const vues = causes.filter((c) => c.vu);
  const visibles = causes.filter((c) => !c.vu).slice(0, Math.max(0, 4 - vues.length));
  const reste = causes.filter((c) => !c.vu).slice(visibles.length);
  const lignes = (l: Cause[]) => (
    <ul>{l.map((c) => (
      <li key={c.si}>{c.si}<span>{c.fiches.map((p) => <a key={p.fiche} href={lien(p)}>{p.nom}</a>)}</span></li>
    ))}</ul>
  );
  return (
    <div className="aod-lupus-causes">
      {vues.length > 0 && <><span className="aod-etiquette">D’après ce que tu as décrit</span>{lignes(vues)}</>}
      {visibles.length > 0 && <><span className="aod-etiquette">{vues.length ? 'Autres causes de choc à chercher' : 'Causes de choc à chercher'}</span>{lignes(visibles)}</>}
      {reste.length > 0 && <details><summary>Voir {reste.length} autres causes</summary>{lignes(reste)}</details>}
      <p className="aod-lupus-gris">{CHOC_HORS_PEAU}</p>
    </div>
  );
}

const minuscule = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
/** Remplacés plutôt que supprimés : l'âge et l'origine aident au diagnostic. */
const REMPLACES: Record<string, string> = { "l'âge exact": 'l’âge exact par une tranche d’âge', 'une ville': 'la ville par sa région ou son pays' };
const majuscule = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const liste = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l.at(-1)}`);
const section = (p: Passage) => (p.h3 ? `${p.h2}, ${minuscule(p.h3)}` : p.h2);
const lien = (p: Passage) => `/pathologies/${p.fiche}#${encodeURIComponent(p.ancre)}`;
const source = (p: Passage): Source => ({ titre: `${p.nom} : ${section(p)}`, organisme: p.relue ? 'Fiche Atlas' : 'Fiche Atlas, en cours de relecture', href: lien(p) });

function Sources({ titre, sources }: { titre: string; sources: Source[] }) {
  if (!sources.length) return null;
  return (
    <div className="aod-sources">
      <span className="aod-etiquette">{titre}</span>
      {sources.map((s, i) => <CarteSource key={s.href + i} numero={i + 1} source={s} />)}
    </div>
  );
}

/** La section de la fiche, telle qu'elle est publiée. Repli sur un extrait si la page ne se charge pas. */
function TexteDeFiche({ p }: { p: Passage }) {
  const [html, setHtml] = React.useState<string | null>(null);
  const [tout, setTout] = React.useState(false);
  const [long, setLong] = React.useState(false);
  const boite = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    let vivant = true;
    texteDeFiche(p.fiche, p.ancre).then((h) => { if (vivant) setHtml(h); }).catch(() => {});
    return () => { vivant = false; };
  }, [p.fiche, p.ancre]);
  React.useLayoutEffect(() => { const b = boite.current; if (b) setLong(b.scrollHeight > b.clientHeight + 8); }, [html]);
  if (!html) return <p>{p.extrait}</p>;
  return (
    <>
      <div ref={boite} className={`aod-lupus-texte${tout ? '' : ' aod-lupus-texte--court'}${long && !tout ? ' aod-lupus-texte--coupe' : ''}`} dangerouslySetInnerHTML={{ __html: html }} />
      {long && <Bouton variante="discret" compact aria-expanded={tout} onClick={() => setTout(!tout)}>{tout ? 'Réduire' : 'Lire tout le passage'}</Bouton>}
    </>
  );
}

function LigneDeDose({ l }: { l: Ligne }) {
  const relue = l.decision === 'valide' || l.decision === 'corrige';
  return (
    <div className="aod-lupus-ligne">
      <p><strong>{l.molecule}</strong>, {minuscule(l.maladie)}, {minuscule(l.qui)}</p>
      <p className="aod-lupus-dose">{l.dose || l.note.replace(/^RCP : /, '') || 'Dose absente'}</p>
      {(l.note || !relue) && (
        <p className="aod-lupus-gris">
          {!l.dose && 'Absente de la fiche, proposée d’après le RCP. '}{l.dose && l.note ? `${l.note} ` : ''}
          {!relue && <span className="aod-lupus-a-relire">Pas encore relu.</span>}
        </p>
      )}
    </div>
  );
}

function sourcesDeDose(lignes: Ligne[]): Source[] {
  const s = new Map<string, Source>();
  for (const l of lignes) {
    s.set(l.fiche, { titre: `Fiche ${l.maladie}`, organisme: 'Atlas', href: `/pathologies/${l.fiche}` });
    if (l.rcp) s.set(l.rcp, { titre: `RCP, ${l.molecule}`, organisme: /ema\.europa/.test(l.rcp) ? 'Agence européenne des médicaments' : 'ANSM, base de données publique des médicaments', href: l.rcp });
  }
  return [...s.values()].slice(0, 4);
}

function Doses({ d, incertain }: { d: NonNullable<Reponse['dose']>; incertain?: boolean }) {
  return (
    <>
      {d.aucune ? <p><strong>Aucune ligne ne correspond à ce patient</strong> (âge, rein ou grossesse). N’extrapole pas les autres : vérifie le RCP.</p>
        : d.lignes.length > 1 ? <p>Plusieurs lignes peuvent correspondre :</p>
          : incertain && <p className="aod-lupus-gris">Je ne suis pas sûr que ce soit la bonne ligne : vérifie la maladie et le patient.</p>}
      {d.lignes.map((l) => <LigneDeDose key={l.molecule + l.maladie + l.qui} l={l} />)}
      {d.autres.length > 0 && (
        <details>
          <summary>Autres lignes ({d.autres.length})</summary>
          {d.autres.map((l) => <LigneDeDose key={l.molecule + l.maladie + l.qui} l={l} />)}
        </details>
      )}
      <Sources titre="Sources" sources={sourcesDeDose(d.lignes.length ? d.lignes : d.autres.slice(0, 2))} />
    </>
  );
}

/** Prépare un texte à coller dans un grand modèle. Il ne part nulle part tout seul. */
function PourUnGrandModele({ r, onRetirer }: { r: Reponse; onRetirer: (mot: string) => void }) {
  const c = r.contexte ?? { cas: false, diag: false, manque: [], questions: [], extraits: [] };
  const [reponses, setReponses] = React.useState<Record<string, string>>({});
  const [info, setInfo] = React.useState('');
  const [ouvert, setOuvert] = React.useState(false);
  const texte = composeContexte({ texte: r.sujet, ...c, reponses });
  const restantes = c.questions.filter((q) => !reponses[q]).slice(0, 3);
  const copier = async () => {
    try { await navigator.clipboard.writeText(texte); setInfo('Copié.'); }
    catch { setOuvert(true); setInfo('Copie refusée par le navigateur : sélectionne le texte ci-dessus.'); }
  };
  return (
    <>
      <h3>{c.cas ? 'Je te prépare le cas pour un grand modèle' : 'Je te prépare la question pour un grand modèle'}</h3>
      {c.manque.length > 0 && <p>Il me manque <strong>{c.manque.join(', ')}</strong>. Écris-les-moi si tu les as, je complète.</p>}
      {restantes.map((q) => (
        <div className="aod-lupus-question" key={q} role="group" aria-label={q}>
          <span>{q}</span>
          <span>
            {([['oui', 'Oui'], ['non', 'Non'], ['passé', 'Passer']] as const).map(([v, l]) => (
              <button key={v} type="button" className={v === 'passé' ? 'aod-lupus-passer' : undefined} onClick={() => { setReponses({ ...reponses, [q]: v }); setInfo(''); }}>{l}</button>
            ))}
          </span>
        </div>
      ))}
      {r.doute.length > 0 && (
        <p className="aod-lupus-gris">Utile au raisonnement ? Sinon, retire :{' '}
          {r.doute.map(([mot]) => <Bouton key={mot} variante="discret" compact onClick={() => onRetirer(mot)}>{mot}</Bouton>)}
        </p>
      )}
      <details open={ouvert} onToggle={(e) => setOuvert(e.currentTarget.open)}>
        <summary>Voir le texte préparé</summary>
        <div className="aod-lupus-prepare">{texte}</div>
      </details>
      <div className="aod-lupus-actions"><Bouton onClick={copier}>Copier le contexte</Bouton><span role="status">{info}</span></div>
      <p className="aod-lupus-vers">À coller dans {VERS.map(([nom, href]) => <a key={nom} href={href} target="_blank" rel="noreferrer">{nom}</a>)}</p>
      <p className="aod-lupus-gris">Relis le texte avant de l’envoyer : mon nettoyage ne repère pas tout.</p>
    </>
  );
}

/** Les tours déjà passés, renvoyés avec chaque message : le serveur ne garde rien. */
const filDe = (tours: Tour[]) => tours.flatMap(({ r }) => (!r || r.voie === 'autre' || r.voie === 'detresse' ? [] : [{
  sujet: r.sujet, voie: r.voie, montre: r.montre ?? '', patient: r.patient ?? '', alerte: r.urgence ? { n: r.urgence.nom, s: r.urgence.signes, f: [r.urgence.fiche, ...(r.urgence.causes ?? []).filter((c, i) => c.vu || i < 4).flatMap((c) => c.fiches)].flatMap((p) => (p ? [p.fiche] : [])) } : r.vigilance ? { n: r.vigilance.nom, s: r.vigilance.signes, douce: true } : null,
}]));

/** Les fiches à comparer au patient, celle à ne pas manquer signalée. */
const pistesEnSources = (p: Reponse['pistes']): Source[] => (p?.fiches ?? []).map((f) => ({ ...source(f), titre: `${f.nom}${f.precis && ` (${minuscule(f.precis)})`}${f.grave ? ' : à ne pas manquer' : ''}` }));

function Corps({ t, r, titre, onNouvelle, onLier, onPreciser, onEcarter, onRetirer }: { t: Tour; r: Reponse; titre: string; onNouvelle: () => void; onLier: () => void; onPreciser: (sens: string) => void; onEcarter: () => void; onRetirer: (mot: string) => void }) {
  const [contexte, setContexte] = React.useState(false);
  const entete = (
    <>
      {r.vigilance && <div className="aod-lupus-rappel"><strong>Urgence possible :</strong> {r.vigilance.nom}{r.vigilance.signes.length > 0 && ` (${r.vigilance.signes.join(', ')})`}. En cas de signe de gravité, appelle le 15.{r.vigilance.fiche && <Sources titre="À ouvrir" sources={[source(r.vigilance.fiche)]} />}</div>}
      {r.ote.length > 0 && !t.envoi.ecartees.length && (
        <p className="aod-lupus-gris">
          {r.ote.some((x) => !REMPLACES[x]) && <>J’ai retiré {liste(r.ote.filter((x) => !REMPLACES[x]))} avant de chercher. </>}
          {r.ote.some((x) => REMPLACES[x]) && <>J’ai remplacé {liste(r.ote.filter((x) => REMPLACES[x]).map((x) => REMPLACES[x]))}.</>}
        </p>
      )}
      {r.reformule && <p className="aod-lupus-gris">J’ai cherché : {r.reformule}</p>}
      {!!r.corrections?.length && <p className="aod-lupus-gris">J’ai lu {liste(r.corrections.map((c) => `« ${c.ecrit} » : ${c.lu}`))}. Si ce n’est pas ça, écris le mot en entier.</p>}
      {r.rappel && <p className="aod-lupus-rappel"><strong>Alerte toujours valable :</strong> {r.rappel.n}{r.rappel.s.length > 0 && ` (${r.rappel.s.join(', ')})`}.</p>}
      {r.phrase && r.voie !== 'echange' && <p>{r.phrase}</p>}
      {r.suite && (
        <p className="aod-lupus-gris">{r.phrase ? '' : <>J’ai compris : {r.sujet} </>}
          <button type="button" className="aod-lupus-lien" onClick={onNouvelle}>C’est un autre sujet</button>
        </p>
      )}
    </>
  );

  if (r.voie === 'detresse') {
    return (
      <>
        <h3>Idées suicidaires</h3>
        <p><strong>S’il s’agit d’un patient</strong> : demande-lui directement s’il pense au suicide, ne le laisse pas seul et appelle un avis psychiatrique en urgence.</p>
        <p><strong>Si c’est toi</strong> : je suis désolé que tu traverses ça, et tu mérites de l’aide maintenant. Appelle le <a href="tel:3114">3114</a>, gratuit, jour et nuit, ou le <a href="tel:15">15</a> en cas de danger immédiat.</p>
        <p className="aod-lupus-gris">Le 3114 répond aussi aux soignants qui s’inquiètent pour quelqu’un.</p>
      </>
    );
  }

  if (r.voie === 'urgence' && r.urgence) {
    const u = r.urgence;
    return (
      <>
        {entete}
        {r.avant && (
          <p className="aod-lupus-gris">J’ai relié ce signe à ce que tu as dit avant : {r.avant}.{' '}
            <button type="button" className="aod-lupus-lien" onClick={onNouvelle}>C’est un autre patient</button>
          </p>
        )}
        <div role="alert">
          <Encadre type="alerte" titre="Urgence possible">
            <h3 style={{ margin: '0 0 6px' }}>{u.nom}</h3>
            <p>Fais examiner ce patient maintenant : senior, dermatologue d’astreinte, réanimation ou SAMU (15) selon son état.</p>
            {u.signes.length > 0 && <p className="aod-lupus-gris" style={{ marginTop: 8 }}>Signes repérés{u.source === 'modele' ? ' à la seconde lecture' : ''} : {u.signes.join(', ')}.</p>}
          </Encadre>
        </div>
        {u.fiche && <Sources titre="À ouvrir" sources={[source(u.fiche)]} />}
        {!!u.causes?.length && <CausesDeChoc causes={u.causes} />}
        {!!r.pistes && <><p>{r.avant ? 'Fiches à comparer avec tout ce que tu as décrit.' : 'Fiches à comparer avec ton patient.'} Ce n’est pas un diagnostic.</p><Sources titre="Fiches à comparer" sources={pistesEnSources(r.pistes)} /></>}
        {u.manquante && <p className="aod-lupus-gris">Cette fiche n’est pas encore rédigée.</p>}
        <div className="aod-lupus-actions"><Bouton variante="secondaire" onClick={onEcarter}>Urgence écartée, continuer</Bouton></div>
      </>
    );
  }

  if (r.voie === 'echange') return <p>{r.phrase}</p>;

  if (r.voie === 'autre') {
    return (
      <>
        {entete}
        <p>Ça m’a l’air d’un autre sujet{titre && <> que <strong>{titre}</strong></>}. Je garde une discussion par problème, pour ne rien mélanger.</p>
        <div className="aod-lupus-actions">
          <Bouton onClick={onNouvelle}>Nouvelle discussion</Bouton>
          <Bouton variante="secondaire" onClick={onLier}>C’est le même problème</Bouton>
        </div>
      </>
    );
  }

  if (r.voie === 'precision' && r.precision) {
    const { ecrit, sens, urgence } = r.precision;
    return (
      <>
        {entete}
        <p>« {ecrit} » a plusieurs sens. De quoi parles-tu ?</p>
        <div className="aod-lupus-actions">{sens.map((x) => <Bouton key={x} variante="secondaire" onClick={() => onPreciser(x)}>{majuscule(x)}</Bouton>)}</div>
        {urgence && <p role="alert"><strong>{urgence} possible : c’est une urgence.</strong> Fais examiner ce patient sans attendre ma réponse.</p>}
        <p className="aod-lupus-gris">Autre chose ? Écris le mot en entier.</p>
      </>
    );
  }

  const montreContexte = r.voie === 'contexte' || contexte;
  const unPatient = r.contexte?.diag || r.voie === 'situation' || r.voie === 'pistes';
  const pistes = r.pistes?.fiches ?? [];
  return (
    <>
      {entete}
      {r.horsTableau && <p><strong>{majuscule(r.horsTableau.ecrit)}</strong>{r.horsTableau.molecule.toLowerCase() !== r.horsTableau.ecrit && ` (${r.horsTableau.molecule})`} n’est pas dans mon tableau de doses. Vérifie le <a href="https://base-donnees-publique.medicaments.gouv.fr/" target="_blank" rel="noreferrer">RCP</a>.</p>}
      {r.sansLigne && r.sansLigne.length > 0 && <p className="aod-lupus-gris">Je n’ai pas de ligne de dose relue pour {liste(r.sansLigne.map(minuscule))} dans ce cas.</p>}
      {r.sansFiche && r.voie !== 'fiche' && <p>Je n’ai pas encore de fiche sur <strong>{r.sansFiche}</strong>.</p>}

      {r.voie === 'fiche' && r.passages?.[0] && (
        <>
          <h3>{r.passages[0].nom}</h3>
          <p className="aod-lupus-gris">{section(r.passages[0])}{r.incertain && '. Je ne suis pas sûr que ce passage réponde à ta question.'}</p>
          <TexteDeFiche p={r.passages[0]} />
          <Sources titre="Source" sources={[source(r.passages[0])]} />
          {r.passages.length > 1 && <details><summary>Autres passages</summary><Sources titre="À lire aussi" sources={r.passages.slice(1).map(source)} /></details>}
        </>
      )}
      {r.voie === 'dose' && r.dose && <Doses d={r.dose} incertain={r.incertain} />}
      {r.voie === 'situation' && r.situation && (
        <>
          <p>J’ai une fiche pour cette situation :</p>
          <h3>{r.situation.nom}</h3>
          {r.situation.passage && <><TexteDeFiche p={r.situation.passage} /><Sources titre="À ouvrir" sources={[source(r.situation.passage)]} /></>}
        </>
      )}
      {r.voie === 'pistes' && pistes[0] && (
        <>
          <p>{r.pistes?.soin
            ? 'Tu ne nommes pas de maladie : le traitement en dépend. Voici les fiches à comparer avec ton patient, ouvertes au traitement. Ce n’est pas un diagnostic.'
            : 'À comparer avec ton patient. Ce sont des fiches à lire, pas un diagnostic.'}</p>
          <h3>{pistes[0].nom}{pistes[0].precis && ` (${minuscule(pistes[0].precis)})`}</h3>
          {pistes[0].grave && <p><strong>À ne pas manquer.</strong></p>}
          {r.pistes?.soin && <p className="aod-lupus-gris">{section(pistes[0])}</p>}
          <TexteDeFiche p={pistes[0]} />
        </>
      )}
      {pistes.length > 0 && <Sources titre={r.voie === 'situation' ? 'Maladies à comparer' : 'Fiches à ouvrir'} sources={pistesEnSources(r.pistes)} />}
      {!!r.pistes?.sansFiche.length && <p className="aod-lupus-gris">Aussi proposé, sans fiche dans Atlas : {liste(r.pistes.sansFiche.map(minuscule))}.</p>}
      {r.voie === 'rien' && !r.horsTableau && <p>Je n’ai rien trouvé dans Atlas. Reformule, ou je prépare ta question pour un grand modèle.</p>}
      {r.voie === 'contexte' && !r.sansFiche && <p>Je n’ai pas de fiche de situation clinique pour ce cas.</p>}

      {r.voie === 'selon' && <><p>Ça dépend de la cause. Ouvre la fiche qui correspond aux signes :</p><Sources titre="À ouvrir" sources={(r.passages ?? []).map(source)} /></>}

      {r.voie !== 'fiche' && r.voie !== 'selon' && r.passages && r.passages.length > 0 && <Sources titre={r.sansFiche ? 'Dans une autre fiche' : 'À lire aussi'} sources={r.passages.slice(0, 2).map(source)} />}

      {montreContexte ? <PourUnGrandModele r={r} onRetirer={onRetirer} /> : (
        <div className="aod-lupus-actions">
          <Bouton variante={['situation', 'pistes', 'rien'].includes(r.voie) ? 'secondaire' : 'discret'} onClick={() => setContexte(true)}>
            {['situation', 'pistes', 'rien'].includes(r.voie) ? 'Préparer un contexte pour un grand modèle' : 'Ce n’est pas ça'}
          </Bouton>
        </div>
      )}
      {unPatient && <p className="aod-lupus-gris">Je n’ai reconnu aucun signe d’urgence. Cela n’en exclut pas une : fie-toi à ton examen.</p>}
    </>
  );
}

export default function Lupus() {
  const [acces, setAcces] = React.useState<'attente' | 'ouvert' | 'code' | 'ferme'>('attente');
  const [saisie, setSaisie] = React.useState('');
  const [tours, setTours] = React.useState<Tour[]>([]);
  const [occupe, setOccupe] = React.useState(false);
  const suivant = React.useRef(0);
  const refTours = React.useRef<Tour[]>([]);
  refTours.current = tours;

  React.useEffect(() => {
    fetch('/api/lupus', { credentials: 'same-origin' }).then((r) => r.json()).then((d) => setAcces(d.acces ?? 'ferme')).catch(() => setAcces('ferme'));
  }, []);
  const enDiscussion = tours.length > 0;
  React.useEffect(() => { document.body.classList.toggle('aod-lupus-discussion', enDiscussion); return () => document.body.classList.remove('aod-lupus-discussion'); }, [enDiscussion]);

  const changer = (id: number, plus: Partial<Tour>) => setTours((l) => l.map((t) => (t.id === id ? { ...t, ...plus } : t)));

  /** Envoie un message déjà nettoyé. `remplace` : le tour à recalculer (« c'est un autre sujet », mot retiré). */
  const poser = async (dit: string, envoi: Tour['envoi'], remplace?: number) => {
    const id = remplace ?? suivant.current++;
    const fil = filDe(refTours.current.filter((t) => t.id < id));
    // Alerte immédiate, avant le réseau : elle s'affiche même si le serveur ne répond pas.
    const net = nettoie(envoi.question);
    const u = alerteDuFil(net.t, envoi.nouveau ? [] : fil, envoi.ecartees);
    const avant = u?.type === 'urgence' && !envoi.nouveau ? dejaDit(net.t, fil) : '';
    const patient = avant && patientDe(fil) ? accroche(avant, net.t) : net.t;
    const local: Reponse | undefined = u ? {
      voie: u.type, suite: false, propre: net.t, sujet: avant ? accroche(avant, net.t) : net.t, patient, avant, ote: net.ote, doute: net.doute as [string, string][],
      ...(u.type === 'urgence' ? { urgence: { nom: u.nom, signes: u.signes, source: 'regles', fiche: null, manquante: false } } : {}),
    } : undefined;
    if (remplace === undefined) setTours((l) => [...l, { id, dit, envoi, r: local }]);
    else changer(id, { dit, envoi, r: local, phrase: undefined, erreur: undefined });
    setOccupe(true);
    try {
      const r = await fetch('/api/lupus', {
        method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson' },
        body: JSON.stringify({ ...envoi, question: net.t, fil }),
      });
      const d = r.headers.get('content-type')?.includes('ndjson') ? await lireFlux(r, (phrase) => changer(id, { phrase })) : await r.json().catch(() => ({}));
      if (r.ok && !d.erreur) changer(id, { r: { ...d, ote: [...new Set([...net.ote, ...d.ote])] } });
      else if (!local) {
        changer(id, { erreur: r.status === 429 ? 'Beaucoup de questions en peu de temps. Réessaie dans quelques minutes.' : r.status === 401 ? 'Ta session est fermée. Saisis à nouveau le code du coffre-fort.' : 'Je ne réponds pas pour le moment. Réessaie, ou cherche dans la bibliothèque.' });
      }
    } catch {
      if (!local) changer(id, { erreur: 'Connexion impossible. Vérifie ton réseau et réessaie.' });
    } finally { setOccupe(false); }
  };

  /** Les urgences déjà écartées suivent la discussion. */
  const ecarteesEnCours = () => tours.at(-1)?.envoi.ecartees ?? [];
  const envoyer = (q: string) => {
    const question = q.trim();
    if (!question || occupe) return;
    setSaisie('');
    poser(nettoie(question).t, { question, nouveau: false, ecartees: ecarteesEnCours() });
  };
  /** Une discussion, un problème : un autre sujet repart d'une page blanche, avec le même message. */
  const nouvelle = (question?: string) => {
    if (occupe) return;
    refTours.current = [];
    setTours([]);
    if (question) poser(nettoie(question).t, { question, nouveau: false, ecartees: [] });
    else window.scrollTo(0, 0);
  };
  const ecarter = (t: Tour) => {
    if (!t.r?.urgence || occupe) return;
    const e = [...t.envoi.ecartees, { n: t.r.urgence.nom, s: t.r.urgence.signes }];
    poser('Urgence écartée, continue.', { question: t.r.sujet, nouveau: true, ecartees: e });
  };

  // À chaque nouveau message, on l'amène en haut de l'écran.
  const dernier = tours.at(-1)?.id;
  React.useEffect(() => {
    if (dernier === undefined) return;
    const e = document.getElementById(`lupus-${dernier}`);
    const reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    e?.scrollIntoView({ block: 'start', behavior: reduit || dernier === 0 ? 'auto' : 'smooth' });
  }, [dernier]);

  const titres = tours.flatMap((t) => t.r?.titre || []);
  const titre = titres.findLast((x) => x.startsWith('Patient')) ?? titres[0] ?? '';
  const zone = <ZoneDeSaisie invite={enDiscussion ? 'Continue sur ce sujet…' : undefined} valeur={saisie} onChange={setSaisie} onEnvoyer={() => envoyer(saisie)} occupe={occupe} />;

  if (enDiscussion) {
    return (
      <div className="aod-lupus-fil">
        <h1 className="aod-sr-only">Discussion avec Lupus</h1>
        <div className="aod-lupus-tete">
          <span>{titre && <strong>{titre}</strong>}<span>Rien n’est conservé.</span></span>
          <Bouton variante="discret" compact onClick={() => nouvelle()}>Nouvelle discussion</Bouton>
        </div>
        <div aria-live="polite" className="aod-fil">
          {tours.map((t) => (
            <div key={t.id} id={`lupus-${t.id}`} className="aod-fil aod-lupus-tour">
              <BulleQuestion>{t.dit}</BulleQuestion>
              {t.r ? (
                <ReponseLupus>
                  <Corps t={t} r={t.r} titre={titre}
                    onNouvelle={() => nouvelle(t.envoi.question)}
                    onLier={() => poser(t.dit, { ...t.envoi, lie: true }, t.id)}
                    onPreciser={(sens) => { const q = remplace(t.r!.sujet, t.r!.precision!.ecrit, sens); poser(q, { ...t.envoi, question: q }, t.id); }}
                    onEcarter={() => ecarter(t)}
                    onRetirer={(mot) => { const q = t.r!.sujet.replace(new RegExp(`\\s*(?:(?:à|de|en|au|habite)\\s+)*${mot.replace(/[^\p{L}]/gu, '.')}(?!\\p{L})`, 'iu'), ''); poser(q, { question: q, nouveau: true, ecartees: t.envoi.ecartees }, t.id); }} />
                </ReponseLupus>
              ) : t.erreur ? <ReponseLupus><p role="alert">{t.erreur}</p></ReponseLupus> : <>{t.phrase && <ReponseLupus><p>{t.phrase}</p></ReponseLupus>}<Chargement texte="Je cherche dans les fiches" /></>}
            </div>
          ))}
        </div>
        <div className="aod-lupus-bas"><div>{zone}</div></div>
      </div>
    );
  }

  return (
    <div className="aod-lupus-attente">
      <div className="aod-lupus-attente__loup"><Lupus3D largeur={230} /></div>
      <h1 className="aod-lupus-attente__titre">
        Bonjour, je suis Lupus,
        <span>ton assistant médical affûté sur la dermatologie</span>
      </h1>
      {acces === 'attente' ? <div className="aod-lupus-place" /> : acces === 'ouvert' ? (
        <>
          <p className="aod-chapo">Pose-moi une question, demande une dose ou décris un patient : je t’ouvre la bonne fiche, avec mes sources.</p>
          <div className="aod-lupus-saisie">{zone}</div>
          <div className="aod-lupus-idees" role="group" aria-label="Exemples fictifs">
            {EXEMPLES.map((e) => <button key={e} type="button" className="aod-pastille" onClick={() => envoyer(e)}>{e}</button>)}
          </div>
        </>
      ) : acces === 'code' ? (
        <>
          <p className="aod-chapo">Je suis en essai avec l’équipe du site. Si tu as le code du coffre-fort, saisis-le puis reviens ici.</p>
          <BoutonLien href="/coffre-fort">Saisir le code</BoutonLien>
        </>
      ) : (
        <>
          <p className="aod-chapo">Je suis encore en préparation. Bientôt, tu pourras me poser tes questions cliniques : je répondrai en citant mes sources.</p>
          <BoutonLien href="/pathologies" variante="secondaire">En attendant, voir les pathologies</BoutonLien>
        </>
      )}
    </div>
  );
}
