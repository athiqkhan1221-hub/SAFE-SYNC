from __future__ import annotations

from app.services.groq_client import (
    ENV_FILE_PATH,
    get_configured_model,
    get_groq_client,
)

__all__ = [
    "ENV_FILE_PATH",
    "get_configured_model",
    "get_groq_client",
    "ask_groq",
]


def ask_groq(user_message: str) -> str:
    """Standalone helper preserved for direct Groq connectivity tests."""
    client = get_groq_client()
    response = client.chat.completions.create(
        model=get_configured_model(),
        messages=[
            {
                "role": "system",
                "content": (
                    "You are the SafeRoute AI assistant. Help users understand "
                    "routes and safety information. Never invent live safety conditions."
                ),
            },
            {"role": "user", "content": user_message},
        ],
        temperature=0.3,
        max_completion_tokens=800,
    )
    return response.choices[0].message.content or ""
