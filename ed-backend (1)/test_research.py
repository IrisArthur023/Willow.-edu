import os
import uuid

os.environ["DATABASE_URL"] = "sqlite:///./test.db"
os.environ["ANTHROPIC_API_KEY"] = "test"

from fastapi.testclient import TestClient
from app import config, research
from app.main import app

client = TestClient(app)
FAKE = {"summary": "S", "notes": [{"heading": "H", "points": ["p"]}], "sources": [], "webSearch": True}


def post(topic="How photosynthesis works", install=None):
    headers = {"X-Install-Id": install} if install else {}
    return client.post("/research", json={"topic": topic}, headers=headers)


def test_validation():
    assert post(install=None).status_code == 400
    assert post(install="not valid!").status_code == 400
    assert post(topic="hi", install=str(uuid.uuid4())).status_code == 400


def test_limit_and_shape(monkeypatch):
    monkeypatch.setattr(research, "run_research", lambda topic: dict(FAKE))
    install = str(uuid.uuid4())
    limit = config.FREE_DAILY_RESEARCH_LIMIT
    for i in range(limit):
        r = post(install=install)
        assert r.status_code == 200 and r.json()["remaining"] == limit - i - 1
        assert {"summary", "notes", "sources"} <= r.json().keys()
    r = post(install=install)
    assert r.status_code == 429 and "error" in r.json()


def test_errors_use_error_key(monkeypatch):
    def boom(topic):
        raise research.ResearchError("Search is busy right now. Try again in a minute.", 503)
    monkeypatch.setattr(research, "run_research", boom)
    r = post(install=str(uuid.uuid4()))
    assert r.status_code == 503 and r.json() == {"error": "Search is busy right now. Try again in a minute."}


def test_blocks_private_addresses():
    for url in ("http://127.0.0.1/", "http://localhost/", "http://169.254.169.254/latest/meta-data",
                "http://10.0.0.5/", "http://192.168.1.1/", "file:///etc/passwd", "ftp://example.com/"):
        assert not research.is_public_url(url), url


def test_text_and_chunks():
    html = "<nav>Menu item that is long enough to keep around here ok</nav><script>var x=1</script><p>" + ("Plants make sugar from light. " * 3) + "</p>"
    text = research.extract_text(html)
    assert "Plants make sugar" in text and "Menu item" not in text and "var x" not in text
    chunks = research.split_chunks("\n".join(["word " * 40] * 20))
    assert len(chunks) > 1 and all(len(c) < 1200 for c in chunks)


def test_full_flow_sources(monkeypatch):
    monkeypatch.setattr(research, "search_web", lambda t, n: [
        {"title": "A", "href": "https://a.example/x", "body": "snippet a " * 10},
        {"title": "B", "href": "https://b.example/y", "body": "snippet b " * 10}])
    monkeypatch.setattr(research, "fetch_text", lambda url: "")
    monkeypatch.setattr(research.vectorstore, "store_and_query",
                        lambda job, q, chunks, k: [chunks[0], chunks[0], chunks[-1]])
    monkeypatch.setattr(research, "write_notes", lambda t, p: {"summary": "S", "notes": []})
    out = research.run_research("topic")
    assert [s["url"] for s in out["sources"]] == ["https://a.example/x", "https://b.example/y"]
