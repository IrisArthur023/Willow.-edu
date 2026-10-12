"""Thin wrapper around py-fsrs so the rest of the app never touches the library directly."""
from datetime import datetime, timezone

from fsrs import Card as FCard  # type: ignore[import-not-found]  # pyright: ignore[reportMissingImports]
from fsrs import Rating, Scheduler  # type: ignore[import-not-found]  # pyright: ignore[reportMissingImports]

scheduler = Scheduler()  # default FSRS parameters; fine until you have real review data


def _naive_utc(dt: datetime) -> datetime:
    return dt.astimezone(timezone.utc).replace(tzinfo=None)


def new_card() -> tuple[str, datetime, int]:
    c = FCard()
    return c.to_json(), _naive_utc(c.due), int(c.state)


def review(fsrs_json: str, rating: int) -> tuple[str, datetime, int, str]:
    """Apply a 1-4 grade. Returns (new_card_json, new_due, new_state, review_log_json)."""
    card, log = scheduler.review_card(FCard.from_json(fsrs_json), Rating(rating))
    return card.to_json(), _naive_utc(card.due), int(card.state), log.to_json()


def retrievability(fsrs_json: str) -> float:
    return scheduler.get_card_retrievability(FCard.from_json(fsrs_json))
