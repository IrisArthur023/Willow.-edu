"""Every setting comes from environment variables or a local .env file. Never hardcode keys."""
import os
from pathlib import Path

from dotenv import load_dotenv

# Loads <project>/.env. Variables already set by your host (Render, Cloud Run, etc.) win over the file.
load_dotenv(Path(__file__).resolve().parent.parent / ".env")


def _int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, default))
    except ValueError:
        return default


def _list(name: str, default: str = "") -> list[str]:
    return [x.strip() for x in os.getenv(name, default).split(",") if x.strip()]


# Database and flashcard generation
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./ed.db")
ANTHROPIC_API_KEY = os.getenv("ANTHROPIC_API_KEY", "")
MODEL = os.getenv("ED_MODEL", "claude-sonnet-5-5")

# Chroma: set CHROMA_API_KEY (+ tenant and database) for Chroma Cloud, otherwise a local folder is used
CHROMA_API_KEY = os.getenv("CHROMA_API_KEY", "")
CHROMA_TENANT = os.getenv("CHROMA_TENANT", "")
CHROMA_DATABASE = os.getenv("CHROMA_DATABASE", "")
CHROMA_PATH = os.getenv("CHROMA_PATH", "./chroma_data")
CHROMA_COLLECTION = os.getenv("CHROMA_COLLECTION", "wits_research")

# Research (DuckDuckGo needs no key)
SEARCH_MAX_RESULTS = _int("SEARCH_MAX_RESULTS", 6)
TOP_K_PASSAGES = _int("TOP_K_PASSAGES", 8)
FETCH_TIMEOUT_SECONDS = _int("FETCH_TIMEOUT_SECONDS", 8)
FREE_DAILY_RESEARCH_LIMIT = _int("FREE_DAILY_RESEARCH_LIMIT", 3)

# CORS: the extension's ID (from chrome://extensions) and any web frontends
EXTENSION_ID = os.getenv("EXTENSION_ID", "")
FRONTEND_ORIGINS = _list("FRONTEND_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")


def describe() -> dict[str, str]:
    """Safe startup summary: says whether things are set, never prints values."""
    on = lambda v: "set" if v else "MISSING"  # noqa: E731
    return {
        "ANTHROPIC_API_KEY": on(ANTHROPIC_API_KEY),
        "Chroma": "cloud" if CHROMA_API_KEY else f"local folder ({CHROMA_PATH})",
        "CHROMA_TENANT/DATABASE": on(CHROMA_TENANT and CHROMA_DATABASE) if CHROMA_API_KEY else "not needed",
        "EXTENSION_ID": on(EXTENSION_ID) if EXTENSION_ID else "not set (any extension allowed)",
    }
