// Données partagées par les pages : modules, fiches publiées, photos prêtes pour l'affichage.
import { getCollection, type CollectionEntry } from 'astro:content';
import { FAMILLES } from '../content.config';

export const MODULES = [
  { id: 'pathologies', libelle: 'Bibliothèque', etiquette: 'Bibliothèque', href: '/pathologies' },
  { id: 'atlas', libelle: 'Atlas', etiquette: 'Atlas', href: '/atlas' },
  { id: 'lupus', libelle: 'Lupus', etiquette: "Lupus, l'assistant", href: '/lupus' },
  { id: 'dermoscopie', libelle: 'Dermoscopie', etiquette: 'Dermoscopie', href: '/dermoscopie' },
  { id: 'coffre-fort', libelle: 'Coffre-fort', etiquette: 'Coffre-fort', href: '/coffre-fort' },
] as const;
export type IdModule = (typeof MODULES)[number]['id'];

/** Adresse des photos libres : le bucket public en production, public/medias en développement. */
export const MEDIA = String(import.meta.env.PUBLIC_MEDIA_URL ?? '/medias').replace(/\/$/, '');

export const estPubliee = (f: CollectionEntry<'fiches'>) => f.data.statut !== 'a-rediger';
/** Version détaillée : publiée dès le brouillon (bandeau « En relecture »), comme la fiche courte. */
export const estProPubliee = (f: CollectionEntry<'fichesPro'>) => f.data.statut !== 'a-rediger';

/** Identifiants des pathologies qui ont une page : fiche courte ou version détaillée publiée. */
export async function idsAvecPage(): Promise<Set<string>> {
  const [fiches, pros] = await Promise.all([getCollection('fiches', estPubliee), getCollection('fichesPro', estProPubliee)]);
  return new Set([...fiches, ...pros].map((f) => f.id));
}

const parTitre = (a: { titre: string }, b: { titre: string }) => a.titre.localeCompare(b.titre, 'fr');

export type ElementListe = { id: string; titre: string; href: string | null; famille: string };

export async function listePathologies(): Promise<ElementListe[]> {
  const [fiches, avecPage] = await Promise.all([getCollection('fiches'), idsAvecPage()]);
  return fiches
    .map((f) => ({ id: f.id, titre: f.data.titre, href: avecPage.has(f.id) ? `/pathologies/${f.id}` : null, famille: f.data.famille }))
    .sort(parTitre);
}

// Catégorie « Urgences », en tête de la Bibliothèque : ces fiches gardent leur famille et y figurent en plus.
// Liste tenue ici (identifiants de fiche) plutôt que dans les fiches, pour ne pas toucher aux fichiers de la production.
export const URGENCES = [
  'anaphylaxie',
  'angioedemes-non-histaminiques',
  'brulures',
  'chocs-toxiques',
  'fasciite-necrosante',
  'ecthyma-gangrenosum',
  'epidermolyse-staphylococcique',
  'erythrodermie',
  'syndrome-de-kaposi-juliusberg',
  'lesions-necrotiques',
  'necroses-digitales',
  'purpura-fulminans',
  'toxidermies',
  'urticaire-aigue',
];

export function famillesOrdonnees() {
  return Object.entries(FAMILLES).map(([id, titre]) => ({ id, titre }));
}

export type CreditPhoto = { citation: string; doi?: string; licence?: string; licenceUrl?: string; modifications?: string };

/** « CC BY-NC 4.0 » → adresse de la licence, que Creative Commons demande d'indiquer. */
export function adresseLicence(licence?: string): string | undefined {
  const m = /^CC (BY(?:-NC)?(?:-ND|-SA)?) (\d\.\d)$/i.exec(licence ?? '');
  return m ? `https://creativecommons.org/licenses/${m[1].toLowerCase()}/${m[2]}/` : undefined;
}

export type PhotoAffichee = {
  id: string;
  pathologie: string;
  pathologieId: string;
  hrefFiche?: string;
  localisation: string;
  lesions: string[];
  legende: string;
  alt: string;
  /** Pour une photo issue d'une publication : la référence à citer (et la licence). */
  source?: string;
  /** La même référence en morceaux, pour les liens vers l'article et la licence. */
  credit?: CreditPhoto;
  etat: 'libre' | 'verrouillee' | 'floutee';
  src?: string;
  srcGrande?: string;
};

/** Les photos verrouillées n'ont ni adresse, ni légende, ni description ici : seules la pathologie et la localisation
    restent, pour les filtres. Le reste est demandé à /api/photos une fois le coffre ouvert. */
export function sourcePhoto(p: CollectionEntry<'photos'>): string | undefined {
  const pub = p.data.publication;
  if (p.data.origine !== 'publication' || !pub) return undefined;
  return [pub.citation, pub.doi ? `doi:${pub.doi}` : null, pub.licence ?? null, pub.modifications ?? null].filter(Boolean).join(' · ');
}

export function creditPhoto(p: CollectionEntry<'photos'>): CreditPhoto | undefined {
  const pub = p.data.publication;
  if (p.data.origine !== 'publication' || !pub) return undefined;
  return { citation: pub.citation, doi: pub.doi, licence: pub.licence, licenceUrl: adresseLicence(pub.licence), modifications: pub.modifications };
}

export async function photosAffichees(filtre?: (p: CollectionEntry<'photos'>) => boolean): Promise<PhotoAffichee[]> {
  const [photos, fiches, avecPage] = await Promise.all([getCollection('photos'), getCollection('fiches'), idsAvecPage()]);
  const fichesParId = new Map(fiches.map((f) => [f.id, f]));
  return photos.filter((p) => (filtre ? filtre(p) : true)).map((p) => {
    const fiche = fichesParId.get(p.data.pathologie.id);
    const verrouillee = p.data.acces === 'verrouillee';
    const dossier = p.data.hebergement === 'site' ? '/publications' : MEDIA;
    const etat = verrouillee ? 'verrouillee' : p.data.localisation === 'Organes génitaux' ? 'floutee' : 'libre';
    return {
      id: p.id,
      pathologie: fiche?.data.titre ?? p.data.pathologie.id,
      pathologieId: p.data.pathologie.id,
      hrefFiche: fiche && avecPage.has(fiche.id) ? `/pathologies/${fiche.id}` : undefined,
      localisation: p.data.localisation,
      lesions: p.data.lesions,
      legende: verrouillee ? '' : p.data.legende,
      alt: verrouillee ? '' : p.data.alt,
      ...(verrouillee ? {} : { source: sourcePhoto(p), credit: creditPhoto(p) }),
      etat,
      ...(verrouillee ? {} : { src: `${dossier}/${p.data.fichier}-480.webp`, srcGrande: `${dossier}/${p.data.fichier}-1600.webp` }),
    };
  });
}
