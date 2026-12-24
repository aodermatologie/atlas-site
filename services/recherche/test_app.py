"""Tests sans télécharger de modèle : l'encodeur est remplacé par un faux."""
import base64
import importlib
import time

import numpy as np
import pytest
from fastapi.testclient import TestClient

J = "j" * 40


class Faux:
    appels: list = []

    def passages(self, textes):
        Faux.appels.append(list(textes))
        return np.stack([self.question(t) for t in textes])

    def question(self, texte):
        v = np.zeros(64, dtype=np.float32)
        for mot in texte.lower().split():
            v[sum(map(ord, mot)) % 64] += 1
        return v / (np.linalg.norm(v) or 1)


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("LUPUS_RECHERCHE_JETON", J)
    monkeypatch.setenv("DONNEES", str(tmp_path))
    import app as module

    module = importlib.reload(module)
    Faux.appels = []
    module.etat_service["index"] = module.Index(Faux())
    with TestClient(module.app) as c:
        c.module = module
        yield c


H = {"Authorization": f"Bearer {J}"}


def attendre(c, version, passages):
    for _ in range(200):
        r = c.post("/index", headers=H, json={"version": version, "passages": passages}).json()
        if r["pret"]:
            return r
        time.sleep(0.01)
    raise AssertionError("index jamais prêt")


def test_refuse_sans_jeton(client):
    assert client.get("/sante").json() == {"ok": True}
    assert client.post("/cherche", json={"q": "zona", "version": "v1v1v1v1"}).status_code == 401
    assert client.post("/cherche", headers={"Authorization": "Bearer non"}, json={"q": "zona"}).status_code == 401


def test_index_puis_cherche(client):
    P = ["zona ophtalmique", "gale traitement", "psoriasis methotrexate"]
    assert client.post("/cherche", headers=H, json={"q": "gale", "version": "version-1"}).json() == {"pret": False, "connue": False}
    attendre(client, "version-1", P)
    r = client.post("/cherche", headers=H, json={"q": "gale traitement", "version": "version-1"}).json()
    s = np.frombuffer(base64.b64decode(r["scores"]), dtype=np.float32)
    assert s.shape == (3,) and int(s.argmax()) == 1


def test_seuls_les_passages_modifies_sont_calcules(client):
    attendre(client, "version-1", ["a b", "c d"])
    attendre(client, "version-2", ["a b", "c d modifié", "e"])
    assert sorted(sum(Faux.appels, [])) == ["a b", "c d", "c d modifié", "e"]
    attendre(client, "version-3", ["e"])
    assert list(client.module.etat_service["index"].versions) == ["version-2", "version-3"]


def test_nettoie_sans_eds_pseudo(client):
    assert client.post("/nettoie", headers=H, json={"q": "M. Dupont"}).json() == {"actif": False, "entites": []}
