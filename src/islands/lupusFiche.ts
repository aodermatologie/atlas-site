// Le texte affiché par Lupus est celui de la fiche publiée : on lit la page de la fiche et on y prend la section.
// Tableaux, encadrés et renvois restent donc identiques, et rien n'est recopié ailleurs.
const pages = new Map<string, Promise<Document>>();

function page(fiche: string): Promise<Document> {
  let p = pages.get(fiche);
  if (!p) {
    p = fetch(`/pathologies/${encodeURIComponent(fiche)}`, { credentials: 'same-origin' }).then(async (r) => {
      if (!r.ok) throw new Error(String(r.status));
      return new DOMParser().parseFromString(await r.text(), 'text/html');
    });
    p.catch(() => pages.delete(fiche));
    pages.set(fiche, p);
  }
  return p;
}

const estTitre3 = (e: Element) => e.tagName === 'H3' || (e.classList.contains('aod-bloc') && e.querySelector(':scope > h3') !== null);

/** HTML de la section `ancre` (titre exclu), jusqu'au titre suivant. null si elle est introuvable. */
export async function texteDeFiche(fiche: string, ancre: string): Promise<string | null> {
  const doc = await page(fiche);
  const racine = doc.querySelector('.aod-fiche[data-contenu="detaillee"]') ?? doc.querySelector('.aod-fiche');
  const titre = racine?.querySelector(`[id="${CSS.escape(ancre)}"]`);
  if (!titre) return null;

  let suite: Element[] = [];
  if (titre.tagName === 'H2') suite = [...(titre.closest('details')?.querySelector('.aod-section__contenu')?.children ?? [])];
  else if (titre.parentElement?.classList.contains('aod-bloc')) return nettoyer([...titre.parentElement.children].filter((e) => e !== titre));
  else for (let e = titre.nextElementSibling; e; e = e.nextElementSibling) suite.push(e);
  const fin = suite.findIndex(estTitre3);
  return nettoyer(fin < 0 ? suite : suite.slice(0, fin));
}

function nettoyer(elements: Element[]): string | null {
  const boite = document.createElement('div');
  for (const e of elements) boite.append(document.importNode(e, true));
  boite.querySelectorAll('script, [data-aod-photos], astro-island').forEach((e) => e.remove());
  boite.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id')); // pas d'identifiants en double dans la discussion
  return boite.textContent?.trim() ? boite.innerHTML : null;
}
