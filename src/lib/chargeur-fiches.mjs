// Chargement des fiches : Astro garde les titres et les statuts, le HTML de chaque fiche va dans un fichier à part.
// Sans cela, le HTML de toutes les fiches (47 Mo pour 406 fiches) finit dans un seul module JavaScript, relu en entier
// à la construction : au-delà de 2 Go de mémoire, Clever Cloud arrête tout (échecs depuis le 22/12/2026).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { glob } from 'astro/loaders';

const DOSSIER = 'fiches-html';
const fichier = (cache, collection, id) => join(cache, DOSSIER, collection, `${encodeURIComponent(id)}.html`);

/** Comme glob(), sans garder en mémoire ni le texte source ni le HTML des fiches. */
export function fichesSurDisque(options) {
  const chargeur = glob({ ...options, retainBody: false });
  return {
    name: 'fiches-sur-disque',
    load: async (contexte) => {
      const { store, collection, config } = contexte;
      const cache = fileURLToPath(config.cacheDir);
      mkdirSync(join(cache, DOSSIER, collection), { recursive: true });
      // Une fiche connue dont le HTML a disparu est relue.
      for (const id of store.keys()) if (!existsSync(fichier(cache, collection, id))) store.delete(id);
      const range = (entree) => {
        writeFileSync(fichier(cache, collection, entree.id), entree.rendered?.html ?? '');
        return store.set({ ...entree, rendered: undefined });
      };
      await chargeur.load({ ...contexte, store: { ...store, set: range } });
    },
  };
}

/** HTML d'une fiche, lu pendant la construction. Une fiche sans fichier arrête la construction plutôt que de sortir vide. */
export function htmlFiche({ collection, id }) {
  return readFileSync(fichier(join(process.cwd(), 'node_modules/.astro'), collection, id), 'utf8');
}
