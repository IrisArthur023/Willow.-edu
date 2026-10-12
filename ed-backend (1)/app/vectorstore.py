"""Chroma wrapper. Cloud if CHROMA_API_KEY is set, otherwise a local on-disk store."""
import logging

from . import config

log = logging.getLogger("ed.vectorstore")
_client = None


def _get_client():
    global _client
    if _client is None:
        import chromadb  # imported lazily so the app starts fast and tests don't need it

        if config.CHROMA_API_KEY:
            if not (config.CHROMA_TENANT and config.CHROMA_DATABASE):
                raise RuntimeError("CHROMA_TENANT and CHROMA_DATABASE must be set when CHROMA_API_KEY is set")
            _client = chromadb.CloudClient(
                tenant=config.CHROMA_TENANT,
                database=config.CHROMA_DATABASE,
                api_key=config.CHROMA_API_KEY,
            )
        else:
            _client = chromadb.PersistentClient(path=config.CHROMA_PATH)
    return _client


def store_and_query(job_id: str, query: str, chunks: list[dict], k: int) -> list[dict]:
    """Embed this request's chunks, return the k most relevant to `query`, then delete them again."""
    col = _get_client().get_or_create_collection(config.CHROMA_COLLECTION)
    try:
        col.add(
            ids=[f"{job_id}-{i}" for i in range(len(chunks))],
            documents=[c["text"] for c in chunks],
            metadatas=[{"job": job_id, "url": c["url"], "title": c["title"] or ""} for c in chunks],
        )
        res = col.query(query_texts=[query], n_results=min(k, len(chunks)), where={"job": job_id})
        return [
            {"text": doc, "url": meta["url"], "title": meta["title"]}
            for doc, meta in zip(res["documents"][0], res["metadatas"][0])
        ]
    finally:
        try:
            col.delete(where={"job": job_id})
        except Exception:
            log.warning("could not clean up chroma job %s", job_id)
