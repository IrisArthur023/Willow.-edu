"""LLM flashcard generation via the Anthropic API (forced tool call = guaranteed structured output)."""
import io

import anthropic
from pypdf import PdfReader

from .config import ANTHROPIC_API_KEY, MODEL

SYSTEM = """You write high-quality study flashcards from a student's notes.
Rules:
- One idea per card. Front is a specific question or prompt; back is a short, self-contained answer.
- Only use facts present in the source text. Never invent content.
- Prefer 'why/how/what is the difference' over trivial recall where the text supports it.
- Give each card a short topic label (2-4 words) so weak areas can be tracked later."""

TOOL = {
    "name": "save_flashcards",
    "description": "Save the generated flashcards.",
    "input_schema": {
        "type": "object",
        "properties": {
            "cards": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "front": {"type": "string"},
                        "back": {"type": "string"},
                        "topic": {"type": "string"},
                    },
                    "required": ["front", "back", "topic"],
                },
            }
        },
        "required": ["cards"],
    },
}


def extract_pdf_text(data: bytes) -> str:
    reader = PdfReader(io.BytesIO(data))
    return "\n\n".join((p.extract_text() or "") for p in reader.pages).strip()


def chunk_text(text: str, max_chars: int = 12000) -> list[str]:
    chunks, cur = [], ""
    for para in text.split("\n\n"):
        if cur and len(cur) + len(para) > max_chars:
            chunks.append(cur)
            cur = ""
        cur += para + "\n\n"
    if cur.strip():
        chunks.append(cur)
    return chunks


def _call(client, prompt: str) -> list[dict]:
    resp = client.messages.create(
        model=MODEL,
        max_tokens=4000,
        system=SYSTEM,
        tools=[TOOL],
        tool_choice={"type": "tool", "name": "save_flashcards"},
        messages=[{"role": "user", "content": prompt}],
    )
    for block in resp.content:
        if block.type == "tool_use":
            return block.input.get("cards", [])
    return []


def generate_cards(text: str, max_cards: int = 20, focus: str | None = None) -> list[dict]:
    if not ANTHROPIC_API_KEY:
        raise RuntimeError("ANTHROPIC_API_KEY is not set")
    client = anthropic.Anthropic(api_key=ANTHROPIC_API_KEY)
    chunks = chunk_text(text)
    per_chunk = max(3, max_cards // max(1, len(chunks)))
    out, seen = [], set()
    for ch in chunks:
        prompt = f"Create up to {per_chunk} flashcards from these notes:\n\n{ch}"
        if focus:
            prompt = (
                f"The student keeps getting '{focus}' wrong. Write up to {per_chunk} NEW practice "
                f"questions on this topic that test the same ideas from a different angle. "
                f"Don't repeat questions already in the notes.\n\n{ch}"
            )
        for c in _call(client, prompt):
            key = c["front"].strip().lower()
            if key and key not in seen:
                seen.add(key)
                out.append({k: c.get(k, "").strip() for k in ("front", "back", "topic")})
    return out[:max_cards]
