# Recherche par le sens de Lupus. Image d'environ 3 Go avec le modèle, 2,5 à 3 Go de mémoire en marche.
FROM python:3.13-slim-bookworm
ENV PYTHONUNBUFFERED=1 HF_HOME=/modeles DONNEES=/donnees
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir torch==2.16.0 --index-url https://download.pytorch.org/whl/cpu \
 && pip install --no-cache-dir -r requirements.txt
# Le modèle est mis dans l'image : le service démarre sans rien télécharger.
RUN python -c "from huggingface_hub import snapshot_download; snapshot_download('Qwen/Qwen3-Embedding-0.6B')"
# EDS-Pseudo, en option : docker compose build --build-arg AVEC_EDS_PSEUDO=1
ARG AVEC_EDS_PSEUDO=0
RUN if [ "$AVEC_EDS_PSEUDO" = "1" ]; then pip install --no-cache-dir "edsnlp[ml]==0.24.0"; fi
COPY app.py .
RUN useradd --create-home lupus && mkdir -p /donnees && chown -R lupus /donnees /modeles
USER lupus
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=120s CMD python -c "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/sante', timeout=4)"
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000", "--no-access-log"]
