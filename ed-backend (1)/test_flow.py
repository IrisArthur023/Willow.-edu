import os
os.environ["DATABASE_URL"] = "sqlite:///./test.db"
os.environ["ANTHROPIC_API_KEY"] = "test"

from fastapi.testclient import TestClient
from app import generation
from app.main import app

client = TestClient(app)


def fake_generate(text, max_cards=20, focus=None):
    return [{"front": f"Q{i}", "back": f"A{i}", "topic": "Cells" if i % 2 else "DNA"} for i in range(4)]


def test_full_flow(monkeypatch):
    monkeypatch.setattr(generation, "generate_cards", fake_generate)
    deck = client.post("/decks", json={"name": "Bio"}).json()
    did = deck["id"]
    cards = client.post(f"/decks/{did}/generate", json={"text": "x" * 60}).json()
    assert len(cards) == 4 and not cards[0]["approved"]
    assert client.get(f"/decks/{did}/due").json() == []            # drafts aren't studied
    client.patch(f"/cards/{cards[0]['id']}", json={"front": "Edited"})
    client.delete(f"/cards/{cards[1]['id']}")
    assert client.post(f"/decks/{did}/approve").json()["approved"] == 3
    due = client.get(f"/decks/{did}/due").json()
    assert len(due) == 3
    for _ in range(3):
        r = client.post(f"/cards/{due[0]['id']}/review", json={"rating": 1})
        assert r.status_code == 200
    stats = client.get(f"/decks/{did}/stats").json()
    assert stats["review_streak_days"] == 1
    weak = client.get(f"/decks/{did}/weak-areas").json()
    assert weak and weak[0]["again_rate"] == 1.0
    assert client.post(f"/cards/{due[0]['id']}/review", json={"rating": 9}).status_code == 422
