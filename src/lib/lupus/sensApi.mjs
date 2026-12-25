// Recherche par le sens avec un modèle hébergé (OVHcloud AI Endpoints, API compatible OpenAI), sans serveur à soi.
// Les vecteurs des passages sont calculés une fois et rangés dans un dossier qui survit aux mises en ligne
// (FS Bucket chez Clever Cloud) : seuls les passages nouveaux ou modifiés sont recalculés. Une question = un seul appel.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DIM = 1024;
const EMPREINTE = 16;
const LIGNE = EMPREINTE + DIM; // empreinte du texte, puis le vecteur, un octet par dimension
const PAR_APPEL = 25; // maximum accepté par OVHcloud
const CONSIGNE = 'Instruct: Question tapée par un interne en dermatologie, avec fautes et abréviations. '
  + 'Retrouve le passage de la fiche qui y répond\nQuery:'; // la même que celle mesurée avec services/recherche

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/** Vecteur ramené à un octet par dimension, de longueur constante : le produit de deux vecteurs mesure leur ressemblance. */
export function compacte(v) {
  const n = Math.hypot(...v) || 1;
  const o = new Int8Array(v.length);
  let max = 0;
  for (const x of v) max = Math.max(max, Math.abs(x));
  const k = 127 / (max || 1);
  let l = 0;
  for (let i = 0; i < v.length; i++) { o[i] = Math.round(v[i] * k); l += o[i] * o[i]; }
  return { o, longueur: Math.sqrt(l) || n };
}

export class SensApi {
  /** @param {string[]} textes textes à indexer, dans l'ordre des documents */
  constructor(textes, { url = 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1', cle, modele = 'Qwen3-Embedding-8B', dossier, fetch: appel = fetch, delai = 3000, pause = 2000 } = {}) {
    Object.assign(this, { textes, url: url.replace(/\/$/, ''), cle, modele, appel, delai, pause });
    // Sans dossier durable, chaque redémarrage repaierait le calcul de toutes les fiches : on préfère ne pas l'activer.
    this.actif = Boolean(cle && dossier && existsSync(dossier));
    if (cle && !this.actif) console.error(`[lupus] recherche par le sens inactive : dossier des vecteurs absent (${dossier ?? 'non réglé'})`);
    this.fichier = dossier ? join(dossier, `${modele.replace(/[^\w.-]/g, '_')}-${DIM}.bin`) : null;
    this.empreintes = textes.map((t) => createHash('sha256').update(t).digest().subarray(0, EMPREINTE));
    this.pret = false;
    this.manque = textes.length;
    this.declaration = null;
  }

  async #vecteurs(textes, delai) {
    const r = await this.appel(`${this.url}/embeddings`, {
      method: 'POST',
      signal: AbortSignal.timeout(delai),
      headers: { 'content-type': 'application/json', authorization: `Bearer ${this.cle}` },
      body: JSON.stringify({ model: this.modele, input: textes, dimensions: DIM }),
    });
    if (!r.ok) throw Object.assign(new Error(`réponse ${r.status}`), { status: r.status });
    const { data } = await r.json();
    const v = [...data].sort((a, b) => a.index - b.index).map((d) => d.embedding);
    if (v.length !== textes.length || v.some((x) => x.length !== DIM)) throw new Error('réponse inattendue');
    return v;
  }

  /** Attend et réessaie si le service est occupé ; abandonne tout de suite si la clé est refusée ou le compte à sec. */
  async #avecReprise(textes) {
    for (let essai = 0; ; essai++) {
      try { return await this.#vecteurs(textes, 60_000); } catch (e) {
        if ([400, 401, 402, 403, 404].includes(e.status) || essai >= 5) throw e;
        await attendre(this.pause * 2 ** essai);
      }
    }
  }

  #lit() {
    const connus = new Map();
    if (!existsSync(this.fichier)) return connus;
    const b = readFileSync(this.fichier);
    for (let i = 0; i + LIGNE <= b.length; i += LIGNE) connus.set(b.toString('latin1', i, i + EMPREINTE), b.subarray(i + EMPREINTE, i + LIGNE));
    // Une ligne coupée par un arrêt brutal, ou beaucoup d'anciens passages : on réécrit un fichier propre.
    const utiles = new Set(this.empreintes.map((e) => e.toString('latin1')));
    if (b.length % LIGNE || b.length / LIGNE > 2 * this.textes.length) {
      const garde = [...connus].filter(([e]) => utiles.has(e)).map(([e, v]) => Buffer.concat([Buffer.from(e, 'latin1'), v]));
      writeFileSync(`${this.fichier}.tmp`, Buffer.concat(garde));
      renameSync(`${this.fichier}.tmp`, this.fichier);
    }
    return connus;
  }

  /** Charge les vecteurs connus et calcule ceux qui manquent. */
  declarer() {
    if (!this.actif || this.pret) return Promise.resolve(this.pret);
    this.declaration ??= this.#prepare().finally(() => { this.declaration = null; });
    return this.declaration;
  }

  async #prepare() {
    const connus = this.#lit();
    const cles = this.empreintes.map((e) => e.toString('latin1'));
    const vus = new Set(); // deux passages identiques ne se calculent qu'une fois
    const reste = [];
    cles.forEach((c, i) => { if (!connus.has(c) && !vus.has(c)) { vus.add(c); reste.push(i); } });
    this.manque = reste.length;
    if (reste.length) console.log(`[lupus] recherche par le sens : ${reste.length} passages à calculer sur ${this.textes.length}`);
    const lots = [];
    for (let i = 0; i < reste.length; i += PAR_APPEL) lots.push(reste.slice(i, i + PAR_APPEL));
    const ouvrier = async () => {
      for (let lot = lots.shift(); lot; lot = lots.shift()) {
        const vecteurs = await this.#avecReprise(lot.map((i) => this.textes[i]));
        const lignes = vecteurs.map((v, k) => {
          const o = Buffer.from(compacte(v).o.buffer);
          connus.set(cles[lot[k]], o);
          return Buffer.concat([this.empreintes[lot[k]], o]);
        });
        appendFileSync(this.fichier, Buffer.concat(lignes));
        this.manque -= lot.length;
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, lots.length) }, ouvrier));
    const m = new Int8Array(this.textes.length * DIM);
    this.longueurs = new Float32Array(this.textes.length);
    cles.forEach((c, i) => {
      const v = new Int8Array(connus.get(c).buffer, connus.get(c).byteOffset, DIM);
      m.set(v, i * DIM);
      this.longueurs[i] = Math.hypot(...v) || 1;
    });
    this.matrice = m;
    this.pret = true;
    if (reste.length) console.log('[lupus] recherche par le sens : prête');
    return true;
  }

  /** @returns {Promise<Float32Array | null>} un score par document, ou null si les vecteurs ne sont pas prêts */
  async scores(question) {
    if (!this.pret) { this.declarer().catch((e) => console.error(`[lupus] recherche par le sens : ${e.message}`)); return null; }
    const [v] = await this.#vecteurs([CONSIGNE + question.slice(0, 3000)], this.delai);
    const { o: q, longueur } = compacte(v);
    const s = new Float32Array(this.textes.length);
    for (let i = 0, k = 0; i < s.length; i++) {
      let somme = 0;
      for (let j = 0; j < DIM; j++, k++) somme += q[j] * this.matrice[k];
      s[i] = somme / (longueur * this.longueurs[i]);
    }
    return s;
  }

  /** EDS-Pseudo ne tourne que sur un serveur à soi. */
  async pseudo() { return { actif: false, entites: [] }; }
}
