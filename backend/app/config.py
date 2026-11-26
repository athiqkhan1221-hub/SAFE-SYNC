import os
from pathlib import Path
from dotenv import load_dotenv
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]
ENV_FILE_PATH = BACKEND_DIR / ".env"

# Explicitly load backend/.env regardless of the terminal's working directory
load_dotenv(dotenv_path=ENV_FILE_PATH, override=True)


def get_groq_api_key() -> str:
    """Read GROQ_API_KEY via os.getenv after ensuring backend/.env is loaded."""
    load_dotenv(dotenv_path=ENV_FILE_PATH, override=False)
    return (os.getenv("GROQ_API_KEY") or "").strip()


def get_groq_model() -> str:
    """Read GROQ_MODEL via os.getenv with default fallback."""
    load_dotenv(dotenv_path=ENV_FILE_PATH, override=False)
    return (os.getenv("GROQ_MODEL") or "openai/gpt-oss-20b").strip()


class Settings(BaseSettings):
    groq_api_key: str = os.getenv("GROQ_API_KEY", "")
    groq_model: str = os.getenv("GROQ_MODEL", "openai/gpt-oss-20b")
    osrm_base_url: str = os.getenv("OSRM_BASE_URL", "https://router.project-osrm.org")
    overpass_base_url: str = os.getenv(
        "OVERPASS_BASE_URL", "https://overpass-api.de/api/interpreter"
    )
    overpass_fallback_url: str = os.getenv(
        "OVERPASS_FALLBACK_URL",
        "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    )
    nominatim_base_url: str = os.getenv(
        "NOMINATIM_BASE_URL", "https://nominatim.openstreetmap.org"
    )
    corridor_radius_meters: int = int(os.getenv("CORRIDOR_RADIUS_METERS", "300"))
    cors_origins: str = os.getenv(
        "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
    )

    model_config = SettingsConfigDict(
        env_file=str(ENV_FILE_PATH),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


settings = Settings()
