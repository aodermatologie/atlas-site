# Service de recherche de Lupus

Il range les passages des fiches selon leur sens (Qwen3-Embedding 0.6B). Seul le serveur du site l'appelle, avec un jeton.
S'il est arrêté, Lupus continue par mots-clés.

## Mise en service sur un VPS

Il faut un VPS de 8 Go de mémoire (4 cœurs conseillés), sous Debian ou Ubuntu, avec Docker.

1. Chez OVH, créez un enregistrement DNS `A` : `recherche.aodermatologie.org` → l'adresse du VPS.
2. Sur le VPS, copiez ce dossier, puis :

   ```bash
   cp .env.example .env
   openssl rand -hex 32        # à coller dans LUPUS_RECHERCHE_JETON
   nano .env
   docker compose up -d --build
   ```

3. `https://recherche.aodermatologie.org/sante` doit répondre `{"ok":true}`.
4. Chez Clever Cloud, ajoutez `LUPUS_RECHERCHE_URL=https://recherche.aodermatologie.org` et le même `LUPUS_RECHERCHE_JETON`, puis redémarrez le site.

Au démarrage, le site envoie ses passages. Le premier calcul prend de 20 minutes à une heure selon le VPS ; Lupus répond par mots-clés en attendant.
Ensuite, seules les fiches modifiées sont recalculées.

```bash
docker compose logs -f recherche     # « index prêt : 4844 passages… »
```

## EDS-Pseudo (option, pas encore essayé)

Le modèle public de l'AP-HP repère les noms, dates, adresses et hôpitaux que les règles du site laissent passer.
Son accès demande d'accepter des conditions sur [Hugging Face](https://huggingface.co/AP-HP/eds-pseudo-public).
Ensuite : `EDS_PSEUDO=1` et `HF_TOKEN=…` dans `.env`, puis `docker compose up -d --build`.

## Ce que le service garde

- Les vecteurs des passages, dans le volume `vecteurs`.
- Aucune question : ni sur disque, ni dans les journaux.

## Tests

```bash
pip install fastapi httpx numpy pytest && python -m pytest
```
