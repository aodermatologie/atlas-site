# Atlas, ouvert de dermatologie

Le site aodermatologie.org : fiches de pathologies, atlas photo, dermoscopie et coffre-fort. Lupus, l'assistant, ouvre la bonne fiche ou la bonne dose ; il reste fermé tant que `LUPUS_ACTIF` vaut `non`.

## Architecture

```
Navigateur ──► Express (server.mjs) : en-têtes de sécurité (CSP, HSTS…)
                 ├─ pages HTML générées à l'avance (dist/client) ─ rapides, sans base de données
                 ├─ /api/coffre        : vérifie le code, ouvre ou ferme la session
                 ├─ /api/photos        : légendes des photos verrouillées      ┐ seulement avec
                 ├─ /api/photos/:id    : relaie une photo verrouillée          ┘ une session valide
                 └─ /api/lupus         : la chaîne de Lupus ──► petit modèle (API) et service de recherche (VPS)
                                              │
Bucket S3 PUBLIC  ◄── photos libres et floutées (lues directement par le navigateur)
Bucket S3 PRIVÉ   ◄── photos verrouillées (lues uniquement par le serveur)
```

- **Astro 7** génère toutes les pages au moment de la construction. Seules les routes `/api/*` tournent sur le serveur.
- **Aucune base de données** pour l'instant. Le contenu est fait de fichiers texte versionnés dans Git. Lupus n'en a pas besoin non plus : ses passages sont refaits à chaque construction, ses vecteurs sont gardés par le service de recherche.
- **React** uniquement pour les parties interactives : recherche, liste, mur de photos, visionneuse, formulaire du coffre-fort.
- Les composants viennent du kit du design system (`src/kit`). Les couleurs, les polices et le mode sombre viennent de `src/styles/tokens.css`.

```
src/
  content/
    fiches/*.md              une fiche par pathologie (Markdown)
    photos/photos.yaml       la liste des photos et leur classement
    dermoscopie/             structures.json + rubriques.yaml
  content.config.ts          le modèle de contenu (vérifié à chaque construction)
  pages/                     une page par fichier ; pages/api = le serveur
  islands/                   parties interactives (React)
  kit/                       composants du design system
  lib/coffre.mjs             code, session, limite d'essais
  lib/stockage.mjs           lecture des photos privées (dossier local ou S3)
  lib/lupus/                 la chaîne de Lupus (nettoyage, urgences, recherche, doses, modèle)
  plugins/rehype-fiche.mjs   sections repliables et encadrés des fiches
services/recherche/          recherche par le sens, à installer sur un VPS
scripts/                     préparation des photos, empreinte du code
tests/                       tests automatiques (npm test)
```

### Recherche par le sens avec OVHcloud (sans serveur à soi)

1. Chez OVHcloud : projet Public Cloud avec un moyen de paiement, puis AI & Machine Learning > AI Endpoints > clé API.
2. Chez Clever Cloud : ajouter un FS Bucket, le relier à l'application, puis `CC_FS_BUCKET=/vecteurs:<hôte du bucket>`.
3. Variables : `LUPUS_SENS_CLE` (la clé), `LUPUS_SENS_DOSSIER=vecteurs`. Redémarrer.

Au premier démarrage, le journal annonce « recherche par le sens : N passages à calculer », puis « prête ». Ensuite, seuls les passages modifiés sont recalculés. Sans clé, sans dossier ou en cas de panne, Lupus continue par mots-clés.

## Travailler en local

Il faut Node 22.23.4 ou plus récent.

```bash
npm install
cp .env.example .env              # puis remplissez COFFRE_CODE_EMPREINTE et SESSION_SECRET (voir plus bas)
npm run photos:preparer           # versions web des photos → public/medias et stockage-local/prive
npm run dev                       # http://localhost:4321
```

Pour tester comme en production : `npm run build`, puis `npm start` sur http://localhost:8080. En local, mettez `COOKIE_SECURE=false` dans `.env`.

Vérifications :

```bash
npm test          # coffre-fort, stockage, mise en forme des fiches
npm run check     # types TypeScript et pages Astro
```

## Écrire une fiche

Chaque pathologie a un fichier `src/content/fiches/<nom>.md`. Le nom du fichier devient l'adresse (`/pathologies/acne`).

```markdown
---
titre: Acné
famille: inflammatoires          # inflammatoires · infections · tumeurs · bulleuses · genodermatoses · autres · therapeutiques · traitements · semiologie
statut: brouillon                # a-rediger · brouillon · relue
chapo: Une ou deux phrases de présentation.
essentiel:
  - Trois à six points à retenir.
sources:
  - titre: Recommandations pour le traitement de l'acné
    organisme: Société française de dermatologie
    annee: 2024
    url: https://…
relecture: { par: Dr X, le: 2026-12-01 }
misAJour: 2026-11-07
---

## Clinique | Lésions rétentionnelles et inflammatoires

Texte, listes, **gras**…

> [!ALERTE]
> Acné fulminans : avis dermatologique en urgence.
```

Le statut contrôle la publication :

| Statut | Effet |
|---|---|
| `a-rediger` | La pathologie est grisée « à venir » et n'a pas de page. |
| `brouillon` | La page est publiée avec le badge « En relecture ». |
| `relue` | La page est publiée sans badge. |

Mise en forme :

- `## Titre | sous-titre` crée une section repliable, fermée par défaut.
- Il y a quatre encadrés : `> [!ALERTE]` (signe d'alerte), `> [!IMPORTANT]` (erreur à ne pas commettre, même aspect), `> [!PRECAUTION]` et `> [!RETENIR]`.
- Une ligne `[[photos]]` place les photos de la pathologie à cet endroit, en général dans « Clinique ». Le nombre de photos s'ajoute au sous-titre de la section (« … · 3 photos »). Sans cette ligne, les photos vont dans une section « Photos » en fin de fiche.
- Pas d'image dans le Markdown : les photos passent toutes par `photos.yaml`.
- Un arbre de décision s'écrit en HTML dans `<div class="aod-arbre">…</div>`, sans ligne vide à l'intérieur (exemple : `purpura-fulminans.md`). Placé dans sa propre section `##`, il reste fermé tant qu'on ne l'ouvre pas.
- Un schéma est un SVG écrit dans le Markdown, sur une seule ligne, dans `<figure class="aod-schema"><div class="aod-schema__cadre">…</div></figure>`, avec les couleurs du site (`var(--aod-…)`).

Si une fiche ne respecte pas le modèle, la construction s'arrête et dit pourquoi, par exemple une famille inconnue ou une photo sans consentement.

## Ajouter des photos

Une photo a l'une de deux origines :

| Origine | Obligatoire | Accès |
|---|---|---|
| `patient` (par défaut) | `consentement` : référence du formulaire signé, jamais l'identité du patient | `libre` ou `verrouillee` |
| `publication` | `publication.citation` : auteurs, titre court, revue, année (affichée avec la photo) | `verrouillee` tant qu'il n'y a ni `publication.autorisation` (accord écrit de l'éditeur), ni licence `CC BY…` |

Si une règle n'est pas respectée, la construction du site s'arrête et dit pourquoi. Une figure de publication ne peut donc pas passer en libre par erreur.

1. Déposez l'original dans `photos-sources/`. Ce dossier n'est **jamais** mis dans Git.
2. Décrivez la photo dans `src/content/photos/photos.yaml` :

   ```yaml
   - id: pemphigus-bouche-01
     fichier: pemphigus-bouche-01        # nom du fichier dans photos-sources/, sans extension
     pathologie: pemphigus               # nom du fichier de la fiche
     localisation: Muqueuses             # liste fixe : voir content.config.ts
     lesions: [Érosion]
     legende: Érosions buccales.
     alt: Muqueuse buccale avec plusieurs érosions.   # description pour les lecteurs d'écran
     acces: verrouillee
     origine: publication
     publication:
       citation: "Dupont A, et al. Titre court. Ann Dermatol Venereol. 2025;152:12-18."
       doi: 10.1016/…
       # licence: CC BY 4.0                 # donne aussi le lien vers la licence
       # modifications: recadrée             # à signaler ; interdit avec une licence ND
       # autorisation: { reference: ACCORD-EDITEUR-01, date: 2027-01-15 }
   ```

   Pour une photo de patient, remplacez `origine` et `publication` par `consentement: { reference: CONS-2026-014, date: 2026-11-07 }`.
3. Lancez `npm run photos:envoyer` pour la production, ou `npm run photos:preparer` en local. Le script :
   - redresse et redimensionne la photo en 480 et 1600 px, au format WebP ;
   - **supprime toutes les métadonnées** (date, appareil, position GPS…), puis vérifie qu'il n'en reste aucune ;
   - envoie une photo `libre` dans le bucket public et une photo `verrouillee` dans le bucket privé.

**Figure sous licence Creative Commons, sans bucket** : ajoutez `hebergement: site`. Le script écrit alors les versions web dans `public/publications/`, à mettre dans Git : elles sont livrées avec le site. C'est refusé pour une photo de patient du service ou une figure sans licence `CC BY…`. La licence ne règle pas le droit à l'image : vérifiez que l'article mentionne le consentement du patient, et recadrez ou masquez le regard si le visage est reconnaissable.

Règles d'affichage :

- **Localisation « Organes génitaux »** : la photo est floutée d'office et s'affiche d'un clic, sans code.
- **Photo verrouillée** : la page n'en contient ni l'image, ni la légende, ni la source. Elle montre seulement le cadenas. Le reste n'est envoyé qu'après validation du code par le serveur.
- **Passer une photo en libre** une fois l'autorisation obtenue : ajoutez `autorisation`, mettez `acces: libre`, relancez `npm run photos:envoyer` (la photo passe dans le bucket public), puis reconstruisez le site.
- **Retirer une photo** (retrait du consentement, demande d'un éditeur) : supprimez sa ligne de `photos.yaml`, reconstruisez le site, puis supprimez les fichiers des buckets.

## Le coffre-fort

```bash
npm run coffre:hacher -- "VOTRE CODE"
```

Cette commande donne deux lignes, `COFFRE_CODE_EMPREINTE=…` et `SESSION_SECRET=…`, à copier dans les variables de l'hébergeur. Le code lui-même n'est enregistré nulle part.

Fonctionnement :

- **Saisie du code** : les espaces et la casse sont ignorés (« aod 2026 » = « AOD2026 »).
- **Limite d'essais** : 5 essais par adresse IP sur 15 minutes. Une limite globale de 200 échecs par heure protège aussi contre les essais répartis sur beaucoup d'adresses. Quand elle est atteinte, le coffre refuse tout le monde jusqu'à la fin de l'heure.
- **Session** :
  - un cookie `HttpOnly`, `SameSite=Strict` et `Secure`, que les scripts de la page ne peuvent pas lire ;
  - il disparaît à la fermeture du navigateur ;
  - il expire de toute façon après 12 heures, même si le navigateur restaure ses cookies.
- **Changer de code** : générez une nouvelle empreinte et augmentez `COFFRE_VERSION`. Toutes les sessions ouvertes se ferment.

Le compteur d'essais est gardé en mémoire. Si un jour le site tourne sur plusieurs serveurs en parallèle, il faudra le déplacer dans Redis ou Postgres.

## Lupus

```
message ─► nettoyage (navigateur, puis serveur)
        ─► urgences, première lecture : règles et constantes ──────────────► alerte
        ─► à partir du deuxième message : même problème ? si oui, question complète ; sinon, nouvelle discussion proposée
        ─► recherche : mots-clés + sens (VPS), verrou sur les médicaments ─► 15 candidats
        ─► petit modèle (Haiku) : choisit un numéro, et relit le message pour les urgences
        ─► s'il hésite : il a réécrit la question en termes médicaux, une seconde recherche, un second choix
        ─► le site affiche le passage de la fiche ou la ligne de dose, tels quels
           sinon : fiche de situation clinique, ou texte à copier dans un grand modèle
```

- Le modèle n'écrit jamais de réponse. Trois textes viennent de lui : le nom d'une urgence repérée à la seconde lecture, la question réécrite quand il a hésité (« J'ai cherché : … »), et la question complète d'une suite (« J'ai compris : … »).
- Une discussion porte sur un seul problème (`fil.mjs`). Les règles refusent une question complète qui ajoute une maladie, un médicament ou un chiffre, et y remettent l'âge, la grossesse et le rein déjà dits quand un médicament est en jeu. La description d'un patient se complète mot pour mot.
- Une alerte déjà montrée ne revient pas pour les mêmes signes : elle reste affichée au-dessus des réponses, jusqu'à « Urgence écartée ».
- Une question réécrite ne peut ni ouvrir une ligne de dose, ni faire d'un patient décrit un diagnostic.
- Une dose choisie est vérifiée par les règles (âge, rein, grossesse). Une dose non relue n'est jamais montrée en accès public.
- Sans clé de modèle, sans VPS ou au-delà du plafond du jour, Lupus continue par règles et mots-clés.
- Rien n'est conservé. Le journal ne note que des noms de liste : « sans fiche : gale », « sans ligne de dose : bisoprolol ».

| `LUPUS_ACTIF` | Qui | Doses non relues |
|---|---|---|
| `non` (par défaut) | personne : la page annonce l'arrivée de Lupus | invisibles |
| `coffre` | qui a saisi le code du coffre-fort | visibles, avec « Pas encore relu » |
| `oui` | tout le monde | invisibles |

Mise en service, dans l'ordre :

1. Clé API : créez-la sur [platform.claude.com](https://platform.claude.com), avec un plafond de dépense mensuel, puis saisissez `ANTHROPIC_API_KEY` chez Clever Cloud.
2. `LUPUS_ACTIF=coffre`, puis redémarrez : Lupus marche déjà, par mots-clés et avec Haiku.
3. Service de recherche : voir [services/recherche](services/recherche/README.md).
4. Doses : prenez vos décisions dans le tableau, téléchargez-le en CSV, puis `npm run lupus:doses -- posologies.csv`.
5. Avant `LUPUS_ACTIF=oui`, voir la liste ci-dessous.

Où changer quoi : `src/lib/lupus/signes.mjs` (les blocs de signes : « 39 », « frissons », « hyperthermie » sont le bloc « fièvre » ; un mot ajouté sert aux urgences et à la recherche ; les mots à ajouter vont dans `donnees/mots-signes.mjs`, contrôlés par `npm run lupus:blocs`, qui trie aussi une liste proposée par Haiku ou par un service), `urgences.mjs` (seuils, associations de signes), `cas.mjs` (situations, questions du contexte), `donnees/alias-maladies.json` (abréviations et synonymes), `modele.mjs` (consignes du modèle).

À faire avant d'ouvrir Lupus à tous :

- [ ] Règles et seuils d'urgence relus par un médecin ; seuils de l'enfant écrits.
- [ ] Doses relues.
- [ ] Essai sur de vraies questions d'internes, sans donnée de patient.
- [ ] Page Confidentialité relue, contrat du fournisseur du modèle et durée de conservation vérifiés avec le DPO.
- [ ] Statut de dispositif médical vérifié : Lupus renvoie à des fiches et ne propose pas de diagnostic.

## Mise en ligne chez Clever Cloud

Les photos relèvent des données de santé. Il faut donc le **contrat HDS** de Clever Cloud : il se demande à un Account Manager, par le formulaire de contact de leur page « Health Data Hosting ». Leur page HDS cite les environnements d'exécution (dont Node.js) et les bases de données, mais pas le stockage objet Cellar. **Demandez explicitement que Cellar soit inclus**, avec une région certifiée (Paris, Gravelines ou Roubaix).

### 1. Les buckets (Cellar)

Créez un add-on **Cellar**, puis deux buckets :

- `aod-photos-publiques`, en lecture publique (règle « public read » sur le bucket) ;
- `aod-photos-privees`, privé.

Envoyez les photos depuis votre ordinateur : remplissez `CELLAR_ADDON_HOST`, `CELLAR_ADDON_KEY_ID`, `CELLAR_ADDON_KEY_SECRET` (affichés dans la console de l'add-on) et les noms des buckets dans `.env`, puis lancez `npm run photos:envoyer`.

### 2. L'application (Node.js)

Créez une application **Node.js**, reliée au dépôt Git, et reliez-lui l'add-on Cellar. Clever Cloud ajoute alors lui-même les variables `CELLAR_ADDON_*`.

Variables d'environnement à saisir (le fichier `variables-clever-cloud.env` est prêt à coller dans le « mode expert ») :

| Variable | Valeur |
|---|---|
| `NODE_ENV` | `production` |
| `CC_POST_BUILD_HOOK` | `npm run build` |
| `ASTRO_TELEMETRY_DISABLED` | `1` |
| `SITE_URL` | `https://aodermatologie.org` |
| `TRUST_PROXY` | `1` |
| `COOKIE_SECURE` | `true` |
| `COFFRE_CODE_EMPREINTE` | sortie de `npm run coffre:hacher` |
| `SESSION_SECRET` | sortie de `npm run coffre:hacher` |
| `COFFRE_VERSION` | `1` |
| `STOCKAGE` | `s3` |
| `S3_BUCKET_PRIVE` | `aod-photos-privees` |
| `S3_BUCKET_PUBLIC` | `aod-photos-publiques` |
| `PUBLIC_MEDIA_URL` | `https://aod-photos-publiques.cellar-c2.services.clever-cloud.com` |

`PUBLIC_MEDIA_URL` est inscrite dans les pages au moment de la construction : si vous la changez, redéployez.

Clever Cloud installe les dépendances, lance `npm run build`, puis démarre `npm start` (le serveur écoute sur le port 8080, comme Clever Cloud l'attend).

### 3. Le domaine

Ajoutez `aodermatologie.org` dans l'onglet « Domain names » de l'application, puis créez chez votre registraire l'enregistrement DNS que Clever Cloud indique. Le certificat HTTPS est fourni automatiquement.

### 4. Contrôle

`https://aodermatologie.org/api/sante` doit répondre `{"ok":true}`. Testez ensuite le coffre-fort avec le code, puis l'affichage d'une photo verrouillée.

### Autre hébergeur

Le `Dockerfile` permet de déployer ailleurs, avec n'importe quel stockage compatible S3 (variables `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_REGION`) :

```bash
docker build --build-arg PUBLIC_MEDIA_URL=https://… -t atlas .
docker run -p 8080:8080 --env-file .env atlas
```

## Sécurité et RGPD : à faire avant l'ouverture

- [ ] Contrat HDS signé avec Clever Cloud, Cellar compris, région France.
- [ ] Figures de publications : autorisation de l'éditeur demandée avant tout passage en libre.
- [ ] Formulaire de consentement patient validé (usage pédagogique en ligne, droit de retrait), pour les photos du service.
- [ ] Registre des consentements tenu hors du site (référence, date, photo concernée).
- [ ] Mentions légales et page Confidentialité complétées (passages [À compléter]).
- [ ] Analyse avec le DPO de l'établissement, si les photos viennent du service.
- [ ] Code du coffre-fort transmis à l'équipe hors du site, jamais écrit dans le dépôt.
- [ ] Fiches relues : passer `statut: relue` et remplir `relecture`.
- [ ] Sauvegarde des buckets activée chez l'hébergeur.

Déjà en place :

- en-têtes de sécurité : CSP, HSTS, anti-iframe, `nosniff` ;
- polices servies par le site (aucun appel à Google) ;
- aucun cookie publicitaire ni de mesure d'audience ;
- métadonnées des photos supprimées et vérifiées ;
- photos verrouillées jamais envoyées sans session valide.

À durcir plus tard : la CSP autorise encore les scripts en ligne d'Astro (`'unsafe-inline'`). Il faudra les remplacer par des empreintes.
