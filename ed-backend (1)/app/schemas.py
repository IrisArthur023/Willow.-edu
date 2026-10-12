from datetime import datetime

from pydantic import BaseModel, Field


class DeckIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    subject: str | None = None


class DeckOut(DeckIn):
    id: int
    created_at: datetime
    model_config = {"from_attributes": True}


class CardIn(BaseModel):
    front: str
    back: str
    topic: str | None = None


class CardPatch(BaseModel):
    front: str | None = None
    back: str | None = None
    topic: str | None = None


class CardOut(BaseModel):
    id: int
    deck_id: int
    front: str
    back: str
    topic: str | None
    approved: bool
    due: datetime
    state: int
    model_config = {"from_attributes": True}


class GenerateIn(BaseModel):
    text: str = Field(min_length=50)
    max_cards: int = Field(default=20, ge=1, le=60)


class PracticeIn(BaseModel):
    topic: str
    max_cards: int = Field(default=5, ge=1, le=20)


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=4, description="1 Again, 2 Hard, 3 Good, 4 Easy")


class ReviewOut(BaseModel):
    card_id: int
    next_due: datetime
    state: int


class ResearchIn(BaseModel):
    topic: str = ""  # validated in the route so errors come back as {"error": ...}
