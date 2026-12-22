"""Recherche par le sens de Lupus. Un petit service privé, appelé seulement par le serveur du site.

- Le site envoie la liste de ses passages (POST /index). Seuls les passages nouveaux ou modifiés sont calculés,
  en arrière-plan : une fiche corrigée ne demande que quelques secondes.
- Le site envoie une question déjà nettoyée (POST /cherche) et reçoit un score par passage.
- Aucune question n'est écrite sur disque ni dans les journaux.
- EDS-Pseudo (AP-HP) est en option : POST /nettoie rend les données identifiantes qu'il repère.
"""
from __future__ import annotations

import base64
import hmac
import logging
import os
import sqlite3
import threading
import time
from contextlib import asynccontextmanager
from hashlib import sha256
from pathlib import Path

import numpy as np
from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

JETON = os.environ.get("LUPUS_RECHERCHE_JETON", "")
DONNEES = Path(os.environ.get("DONNEES", "./donnees"))
MODELE = os.environ.get("MODELE", "Qwen/Qwen3-Embedding-0.6B")
# bfloat16 : moitié moins de mémoire, mais lent sur un processeur ancien. float32 : 2,5 Go, partout.
PRECISION = os.environ.get("PRECISION", "float32")
EDS_PSEUDO = os.environ.get("EDS_PSEUDO", "0") == "1"
CONSIGNE = (
    "Instruct: Question tapée par un interne en dermatologie, avec fautes et abréviations. "
    "Retrouve le passage de la fiche qui y répond\nQuery:"
)
LOT = 16
journal = logging.getLogger("uvicorn.error")


def cle(texte: str) -> str:
    return sha256(f"{MODELE}\n{texte}".encode()).hexdigest()


class Encodeur:
    """Qwen3-Embedding. Un seul calcul à la fois ; les questions passent avant l'indexation."""

    def __init__(self) -> None:
        import torch
        from sentence_transformers import SentenceTransformer

        torch.set_num_threads(int(os.environ.get("FILS", os.cpu_count() or 2)))
        self.m = SentenceTransformer(MODELE, device="cpu", model_kwargs={"dtype": getattr(torch, PRECISION)})
        self.m.max_seq_length = 256
        self.verrou = threading.Lock()

    def passages(self, textes: list[str]) -> np.ndarray:
        with self.verrou:
            return self.m.encode(textes, batch_size=LOT, normalize_embeddings=True).astype(np.float32)

    def question(self, texte: str) -> np.ndarray:
        with self.verrou:
            return self.m.encode([texte], prompt=CONSIGNE, normalize_embeddings=True)[0].astype(np.float32)


class Index:
    """Vecteurs gardés sur disque par empreinte du texte ; versions du site gardées en mémoire (les deux dernières)."""

    def __init__(self, encodeur) -> None:
        DONNEES.mkdir(parents=True, exist_ok=True)
        self.encodeur = encodeur
        self.base = sqlite3.connect(DONNEES / "vecteurs.sqlite", check_same_thread=False)
        self.base.execute("CREATE TABLE IF NOT EXISTS vecteurs (cle TEXT PRIMARY KEY, v BLOB NOT NULL)")
        self.acces = threading.Lock()
        self.versions: dict[str, dict] = {}
        self.dernier = threading.Lock()

    def lire(self, cles: list[str]) -> dict[str, np.ndarray]:
        trouves: dict[str, np.ndarray] = {}
        with self.acces:
            for i in range(0, len(cles), 500):
                lot = cles[i : i + 500]
                for c, v in self.base.execute(f"SELECT cle, v FROM vecteurs WHERE cle IN ({','.join('?' * len(lot))})", lot):
                    trouves[c] = np.frombuffer(v, dtype=np.float32)
        return trouves

    def declarer(self, version: str, textes: list[str]) -> dict:
        etat = self.versions.get(version)
        if etat is None:
            cles = [cle(t) for t in textes]
            connus = self.lire(cles)
            manque = {c: t for c, t in zip(cles, textes) if c not in connus}
            etat = {"cles": cles, "total": len(textes), "manque": len(manque), "matrice": None}
            self.versions[version] = etat
            for ancienne in list(self.versions)[:-2]:
                del self.versions[ancienne]
            threading.Thread(target=self.calculer, args=(etat, manque), daemon=True).start()
        return {"version": version, "pret": etat["matrice"] is not None, "total": etat["total"], "manque": etat["manque"]}

    def calculer(self, etat: dict, manque: dict[str, str]) -> None:
        with self.dernier:  # une indexation à la fois
            try:
                debut = time.time()
                a_faire = sorted(manque.items(), key=lambda x: len(x[1]))
                for i in range(0, len(a_faire), LOT):
                    lot = a_faire[i : i + LOT]
                    v = self.encodeur.passages([t for _, t in lot])
                    with self.acces, self.base:
                        self.base.executemany("INSERT OR REPLACE INTO vecteurs VALUES (?, ?)", [(c, x.tobytes()) for (c, _), x in zip(lot, v)])
                    etat["manque"] = len(a_faire) - i - len(lot)
                    time.sleep(0.01)  # laisse passer une question en attente
                tous = self.lire(etat["cles"])
                etat["matrice"] = np.stack([tous[c] for c in etat["cles"]])
                journal.info("index prêt : %d passages, %d calculés en %d s", etat["total"], len(a_faire), time.time() - debut)
            except Exception:
                journal.exception("indexation interrompue")
                self.versions = {k: v for k, v in self.versions.items() if v is not etat}  # le site redéclarera

    def chercher(self, version: str, question: str) -> np.ndarray | None:
        etat = self.versions.get(version)
        if etat is None or etat["matrice"] is None:
            return None
        return etat["matrice"] @ self.encodeur.question(question)


class Pseudo:
    """EDS-Pseudo, modèle public de l'AP-HP. Accès à accepter sur Hugging Face, puis HF_TOKEN."""

    def __init__(self) -> None:
        import edsnlp

        self.nlp = edsnlp.load("AP-HP/eds-pseudo-public", auto_update=True)
        self.verrou = threading.Lock()

    def reperer(self, texte: str) -> list[dict]:
        with self.verrou:
            doc = self.nlp(texte)
        return [{"type": e.label_, "debut": e.start_char, "fin": e.end_char} for e in doc.ents]


etat_service: dict = {"index": None, "pseudo": None}


@asynccontextmanager
async def vie(_: FastAPI):
    if len(JETON) < 32:
        raise RuntimeError("LUPUS_RECHERCHE_JETON doit faire au moins 32 caractères")
    if etat_service["index"] is None:
        etat_service["index"] = Index(Encodeur())
    if EDS_PSEUDO and etat_service["pseudo"] is None:
        etat_service["pseudo"] = Pseudo()
    yield


app = FastAPI(title="Recherche Lupus", docs_url=None, redoc_url=None, openapi_url=None, lifespan=vie)


def autorise(authorization: str = Header(default="")) -> None:
    if not hmac.compare_digest(authorization.encode(), f"Bearer {JETON}".encode()):
        raise HTTPException(401)


class DemandeIndex(BaseModel):
    version: str = Field(min_length=8, max_length=80)
    passages: list[str] = Field(min_length=1, max_length=50_000)


class Question(BaseModel):
    q: str = Field(min_length=1, max_length=3000)
    version: str = Field(default="", max_length=80)


@app.get("/sante")
def sante() -> dict:
    return {"ok": True}


@app.post("/index", dependencies=[Depends(autorise)])
def index(d: DemandeIndex) -> dict:
    return etat_service["index"].declarer(d.version, d.passages)


@app.post("/cherche", dependencies=[Depends(autorise)])
def cherche(d: Question) -> dict:
    s = etat_service["index"].chercher(d.version, d.q)
    if s is None:
        return {"pret": False, "connue": d.version in etat_service["index"].versions}
    return {"pret": True, "scores": base64.b64encode(s.astype(np.float32).tobytes()).decode()}


@app.post("/nettoie", dependencies=[Depends(autorise)])
def nettoie(d: Question) -> dict:
    p = etat_service["pseudo"]
    return {"actif": False, "entites": []} if p is None else {"actif": True, "entites": p.reperer(d.q)}
