from __future__ import annotations

import os
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from groq import Groq

BACKEND_DIR = Path(__file__).resolve().parents[2]
ENV_FILE_PATH = BACKEND_DIR / ".env"
DEFAULT_MODEL = "openai/gpt-oss-20b"

load_dotenv(dotenv_path=ENV_FILE_PATH, override=True)


def get_groq_client(api_key: Optional[str] = None) -> Groq:
    """Create a configured official Groq client using GROQ_API_KEY from backend/.env."""
    load_dotenv(dotenv_path=ENV_FILE_PATH, override=False)
    resolved_key = (
        api_key if api_key is not None else os.getenv("GROQ_API_KEY") or ""
    ).strip()
    if not resolved_key:
        raise RuntimeError(
            f"GROQ_API_KEY is missing. Set GROQ_API_KEY in '{ENV_FILE_PATH}'."
        )
    # Disable internal SDK retries so orchestrator controls 2s/4s/8s backoff cleanly
    return Groq(api_key=resolved_key, timeout=45.0, max_retries=0)


def get_configured_model() -> str:
    load_dotenv(dotenv_path=ENV_FILE_PATH, override=False)
    return (os.getenv("GROQ_MODEL") or DEFAULT_MODEL).strip()
