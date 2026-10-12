import logging
import re
from datetime import date, timedelta

from fastapi import Depends, FastAPI, File, Header, HTTPException, UploadFile  # pyright: ignore[reportMissingImports]
from fastapi.responses import JSONResponse  # pyright: ignore[reportMissingImports]
from fastapi.middleware.cors import CORSMiddleware  # pyright: ignore[reportMissingImports]
from sqlalchemy import func, select  # pyright: ignore[reportMissingImports]
from sqlalchemy.orm import Session  # pyright: ignore[reportMissingImports]

from . import config, generation, models, research, scheduling
from .db import Base, engine, get_db
from .schemas import (CardIn, CardOut, CardPatch, DeckIn, DeckOut, GenerateIn,
                      PracticeIn, ResearchIn, ReviewIn, ReviewOut)

Base.metadata.create_all(engine)
app = FastAPI(title="Ed - Study Buddy API")
log = logging.getLogger("uvicorn.error")
for _name, _state in config.describe().items():
    log.info("config %s: %s", _name, _state)

# Only your frontend and your own extension may call this API from a browser.
_ext = re.escape(config.EXTENSION_ID) if config.EXTENSION_ID else "[a-p]{32}"
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.FRONTEND_ORIGINS,
    allow_origin_regex=rf"^chrome-extension://{_ext}$",
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-Install-Id"],
)


@app.get("/health")
def health():
    return {"ok": True}


def _deck(db: Session, deck_id: int) -> models.Deck:
    d = db.get(models.Deck, deck_id)
    if not d:
        raise HTTPException(404, "Deck not found")
    return d


def _card(db: Session, card_id: int) -> models.Card:
    c = db.get(models.Card, card_id)
    if not c:
        raise HTTPException(404, "Card not found")
    return c


def _add_cards(db, deck_id, items, approved=False) -> list[models.Card]:
    out = []
    for it in items:
        fjson, due, state = scheduling.new_card()
        c = models.Card(deck_id=deck_id, front=it["front"], back=it["back"], topic=it.get("topic") or None,
                        approved=approved, fsrs_json=fjson, due=due, state=state)
        db.add(c)
        out.append(c)
    db.commit()
    for c in out:
        db.refresh(c)
    return out


# ---------- decks ----------
@app.post("/decks", response_model=DeckOut)
def create_deck(body: DeckIn, db: Session = Depends(get_db)):
    d = models.Deck(**body.model_dump())
    db.add(d); db.commit(); db.refresh(d)
    return d


@app.get("/decks", response_model=list[DeckOut])
def list_decks(db: Session = Depends(get_db)):
    return db.scalars(select(models.Deck).order_by(models.Deck.created_at.desc())).all()


@app.delete("/decks/{deck_id}", status_code=204)
def delete_deck(deck_id: int, db: Session = Depends(get_db)):
    db.delete(_deck(db, deck_id)); db.commit()


# ---------- generation (cards land as unapproved drafts) ----------
def _generate(db, deck_id, text, max_cards, focus=None):
    _deck(db, deck_id)
    try:
        items = generation.generate_cards(text, max_cards, focus)
    except RuntimeError as e:
        raise HTTPException(503, str(e))
    if not items:
        raise HTTPException(422, "No cards could be generated from that text")
    return _add_cards(db, deck_id, items, approved=False)


@app.post("/decks/{deck_id}/generate", response_model=list[CardOut])
def generate_from_text(deck_id: int, body: GenerateIn, db: Session = Depends(get_db)):
    return _generate(db, deck_id, body.text, body.max_cards)


@app.post("/decks/{deck_id}/generate-pdf", response_model=list[CardOut])
async def generate_from_pdf(deck_id: int, file: UploadFile = File(...), max_cards: int = 20,
                            db: Session = Depends(get_db)):
    if not (file.filename or "").lower().endswith(".pdf"):
        raise HTTPException(400, "Please upload a .pdf file")
    text = generation.extract_pdf_text(await file.read())
    if len(text) < 50:
        raise HTTPException(422, "No extractable text (scanned PDFs need OCR, not supported yet)")
    return _generate(db, deck_id, text, max_cards)


@app.post("/decks/{deck_id}/practice", response_model=list[CardOut])
def practice_for_weak_topic(deck_id: int, body: PracticeIn, db: Session = Depends(get_db)):
    """Phase 3: new questions on a weak topic, seeded from the student's existing cards on it."""
    cards = db.scalars(select(models.Card).where(models.Card.deck_id == deck_id,
                                                 models.Card.topic == body.topic)).all()
    if not cards:
        raise HTTPException(404, "No cards with that topic")
    text = "\n\n".join(f"Q: {c.front}\nA: {c.back}" for c in cards)
    text = text if len(text) >= 50 else text + " " * (50 - len(text))
    return _generate(db, deck_id, text, body.max_cards, focus=body.topic)


# ---------- cards ----------
@app.get("/decks/{deck_id}/cards", response_model=list[CardOut])
def list_cards(deck_id: int, approved: bool | None = None, db: Session = Depends(get_db)):
    q = select(models.Card).where(models.Card.deck_id == deck_id)
    if approved is not None:
        q = q.where(models.Card.approved == approved)
    return db.scalars(q.order_by(models.Card.id)).all()


@app.post("/decks/{deck_id}/cards", response_model=CardOut)
def add_card(deck_id: int, body: CardIn, db: Session = Depends(get_db)):
    _deck(db, deck_id)
    return _add_cards(db, deck_id, [body.model_dump()], approved=True)[0]


@app.patch("/cards/{card_id}", response_model=CardOut)
def edit_card(card_id: int, body: CardPatch, db: Session = Depends(get_db)):
    c = _card(db, card_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        setattr(c, k, v)
    db.commit(); db.refresh(c)
    return c


@app.delete("/cards/{card_id}", status_code=204)
def delete_card(card_id: int, db: Session = Depends(get_db)):
    db.delete(_card(db, card_id)); db.commit()


@app.post("/decks/{deck_id}/approve", response_model=dict)
def approve_all(deck_id: int, db: Session = Depends(get_db)):
    """Approve every remaining draft in a deck (delete the bad ones first)."""
    drafts = db.scalars(select(models.Card).where(models.Card.deck_id == deck_id,
                                                  models.Card.approved.is_(False))).all()
    for c in drafts:
        c.approved = True
    db.commit()
    return {"approved": len(drafts)}


# ---------- study ----------
@app.get("/decks/{deck_id}/due", response_model=list[CardOut])
def due_cards(deck_id: int, limit: int = 20, db: Session = Depends(get_db)):
    now = models.utcnow()
    return db.scalars(select(models.Card).where(
        models.Card.deck_id == deck_id, models.Card.approved.is_(True), models.Card.due <= now
    ).order_by(models.Card.due).limit(limit)).all()


@app.post("/cards/{card_id}/review", response_model=ReviewOut)
def review_card(card_id: int, body: ReviewIn, db: Session = Depends(get_db)):
    c = _card(db, card_id)
    if not c.approved:
        raise HTTPException(400, "Approve this card before studying it")
    c.fsrs_json, c.due, c.state, log_json = scheduling.review(c.fsrs_json, body.rating)
    db.add(models.Review(card_id=c.id, rating=body.rating, log_json=log_json))
    db.commit()
    return ReviewOut(card_id=c.id, next_due=c.due, state=c.state)


# ---------- stats & weak areas ----------
@app.get("/decks/{deck_id}/stats")
def stats(deck_id: int, db: Session = Depends(get_db)):
    _deck(db, deck_id)
    now = models.utcnow()
    approved = models.Card.approved.is_(True)
    total = db.scalar(select(func.count()).select_from(models.Card).where(models.Card.deck_id == deck_id, approved))
    due = db.scalar(select(func.count()).select_from(models.Card).where(
        models.Card.deck_id == deck_id, approved, models.Card.due <= now))
    mastered = db.scalar(select(func.count()).select_from(models.Card).where(
        models.Card.deck_id == deck_id, approved, models.Card.state == 2))  # graduated to Review
    days = {d for (d,) in db.execute(
        select(func.date(models.Review.reviewed_at)).join(models.Card).where(models.Card.deck_id == deck_id)).all()}
    streak, day = 0, date.today()
    while str(day) in {str(d) for d in days}:
        streak += 1; day -= timedelta(days=1)
    return {"cards": total, "due_now": due, "graduated": mastered, "review_streak_days": streak}


@app.get("/decks/{deck_id}/weak-areas")
def weak_areas(deck_id: int, min_reviews: int = 3, db: Session = Depends(get_db)):
    rows = db.execute(
        select(models.Card.topic, func.count(models.Review.id),
               func.sum(func.iif(models.Review.rating == 1, 1, 0)) if engine.dialect.name == "sqlite"
               else func.sum(models.Review.rating == 1))
        .join(models.Review).where(models.Card.deck_id == deck_id, models.Card.topic.is_not(None))
        .group_by(models.Card.topic)).all()
    out = [{"topic": t, "reviews": n, "again_rate": round((a or 0) / n, 2)} for t, n, a in rows if n >= min_reviews]
    return sorted(out, key=lambda x: x["again_rate"], reverse=True)


# ---------- research (called by the Wits browser extension) ----------
INSTALL_ID_RE = re.compile(r"^[A-Za-z0-9-]{8,64}$")


def _err(message: str, status: int) -> JSONResponse:
    return JSONResponse({"error": message}, status_code=status)


@app.post("/research")
def research_topic(body: ResearchIn, x_install_id: str | None = Header(default=None), db: Session = Depends(get_db)):
    if not x_install_id or not INSTALL_ID_RE.match(x_install_id):
        return _err("Missing or invalid install ID.", 400)
    topic = body.topic.strip()
    if not 3 <= len(topic) <= 500:
        return _err("Describe what you're learning in 3 to 500 characters.", 400)

    day = models.utcnow().date().isoformat()
    usage = db.scalar(select(models.ResearchUsage).where(
        models.ResearchUsage.install_id == x_install_id, models.ResearchUsage.day == day))
    used = usage.count if usage else 0
    limit = config.FREE_DAILY_RESEARCH_LIMIT
    if used >= limit:
        return _err("You've used today's free researches. Come back tomorrow or upgrade to Wits Pro.", 429)

    try:
        result = research.run_research(topic)
    except research.ResearchError as e:
        return _err(str(e), e.status)
    except Exception:
        log.exception("research failed")
        return _err("Something went wrong while researching. Try again.", 500)

    if usage:
        usage.count += 1
    else:
        db.add(models.ResearchUsage(install_id=x_install_id, day=day, count=1))
    db.commit()
    return {**result, "remaining": limit - used - 1}
