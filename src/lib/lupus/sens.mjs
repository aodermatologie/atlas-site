// Client du service de recherche par le sens (services/recherche, sur le VPS). S'il est absent ou lent, Lupus continue par mots-clés.
import { createHash } from 'node:crypto';

export class Sens {
  /** @param {string[]} textes textes à indexer, dans l'ordre des documents */
  constructor(textes, { adresse, jeton, fetch: appel = fetch, delai = 3000 } = {}) {
    Object.assign(this, { textes, adresse: adresse?.replace(/\/$/, ''), jeton, appel, delai });
    this.version = createHash('sha256').update(JSON.stringify(textes)).digest('hex').slice(0, 32);
    this.actif = Boolean(adresse && jeton);
    this.pret = false;
    this.declaration = null;
  }

  async #poste(chemin, corps, delai = this.delai) {
    const r = await this.appel(this.adresse + chemin, {
      method: 'POST',
      signal: AbortSignal.timeout(delai),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.jeton}` },
      body: JSON.stringify(corps),
    });
    if (!r.ok) throw new Error(`recherche : réponse ${r.status}`);
    return r.json();
  }

  /** Envoie la liste des passages. Le service ne calcule que les nouveaux. */
  declarer() {
    if (!this.actif) return Promise.resolve(false);
    this.declaration ??= this.#poste('/index', { version: this.version, passages: this.textes }, 30_000)
      .then((r) => { this.pret = r.pret; return r.pret; })
      .finally(() => { this.declaration = null; });
    return this.declaration;
  }

  /** @returns {Promise<Float32Array | null>} un score par document, ou null si le service n'est pas prêt */
  async scores(question) {
    if (!this.actif) return null;
    const r = await this.#poste('/cherche', { q: question.slice(0, 3000), version: this.version });
    if (!r.pret) {
      this.pret = false;
      if (!r.connue) this.declarer().catch(() => {}); // service redémarré : on lui redonne la liste
      return null;
    }
    this.pret = true;
    const o = Buffer.from(r.scores, 'base64');
    const s = new Float32Array(o.buffer.slice(o.byteOffset, o.byteOffset + o.byteLength));
    return s.length === this.textes.length ? s : null;
  }

  /** Repérages d'EDS-Pseudo. `actif: false` si le service ne l'a pas. */
  async pseudo(question) {
    if (!this.actif) return { actif: false, entites: [] };
    return this.#poste('/nettoie', { q: question.slice(0, 3000) });
  }
}
