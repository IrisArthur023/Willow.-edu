from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint  # type: ignore[reportMissingImports]
from sqlalchemy.orm import Mapped, mapped_column, relationship  # type: ignore[reportMissingImports]

from .db import Base


def utcnow() -> datetime:
    """Naive UTC (SQLite drops tzinfo, so we store naive UTC everywhere)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Deck(Base):
    __tablename__ = "decks"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    subject: Mapped[str | None] = mapped_column(String(100), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    cards: Mapped[list["Card"]] = relationship(back_populates="deck", cascade="all, delete-orphan")


class Card(Base):
    __tablename__ = "cards"
    id: Mapped[int] = mapped_column(primary_key=True)
    deck_id: Mapped[int] = mapped_column(ForeignKey("decks.id"), index=True)
    front: Mapped[str] = mapped_column(Text)
    back: Mapped[str] = mapped_column(Text)
    topic: Mapped[str | None] = mapped_column(String(200), nullable=True, index=True)
    approved: Mapped[bool] = mapped_column(Boolean, default=False)  # drafts aren't studied
    state: Mapped[int] = mapped_column(Integer, default=1)  # FSRS state (1=Learning, 2=Review, 3=Relearning)
    due: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    fsrs_json: Mapped[str] = mapped_column(Text)  # full py-fsrs Card state
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    deck: Mapped[Deck] = relationship(back_populates="cards")
    reviews: Mapped[list["Review"]] = relationship(back_populates="card", cascade="all, delete-orphan")


class Review(Base):
    __tablename__ = "reviews"
    id: Mapped[int] = mapped_column(primary_key=True)
    card_id: Mapped[int] = mapped_column(ForeignKey("cards.id"), index=True)
    rating: Mapped[int] = mapped_column(Integer)  # 1 Again, 2 Hard, 3 Good, 4 Easy
    reviewed_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, index=True)
    log_json: Mapped[str] = mapped_column(Text)  # py-fsrs ReviewLog, kept for future parameter optimization
    card: Mapped[Card] = relationship(back_populates="reviews")


class ResearchUsage(Base):
    """Free-tier counter: researches per install per day (used by POST /research)."""
    __tablename__ = "research_usage"
    __table_args__ = (UniqueConstraint("install_id", "day"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    install_id: Mapped[str] = mapped_column(String(64), index=True)
    day: Mapped[str] = mapped_column(String(10))  # YYYY-MM-DD, UTC
    count: Mapped[int] = mapped_column(Integer, default=0)
