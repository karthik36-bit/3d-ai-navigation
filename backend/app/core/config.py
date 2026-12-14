from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_ENV_PATH = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Application settings loaded from environment variables and .env."""

    model_config = SettingsConfigDict(
        env_file=str(BACKEND_ENV_PATH),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "AI Smart 3D Navigation API"
    APP_VERSION: str = "1.0.0"
    APP_ENV: str = "development"
    APP_HOST: str = "0.0.0.0"
    APP_PORT: int = 8000
    LOG_LEVEL: str = "INFO"

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Private server-side API keys (never exposed to clients)
    GROQ_API_KEY: str = ""
    GROQ_MODEL: str = "openai/gpt-oss-120b"
    GEOAPIFY_API_KEY: str = ""
    MAPILLARY_ACCESS_TOKEN: str = ""

    # Routing providers (OSRM public or self-hosted)
    OSRM_BASE_URL: str = "https://router.project-osrm.org"
    OSRM_DRIVING_URL: str = "https://routing.openstreetmap.de/routed-car"
    OSRM_WALKING_URL: str = "https://routing.openstreetmap.de/routed-foot"
    OSRM_CYCLING_URL: str = "https://routing.openstreetmap.de/routed-bike"

    # Database & Optional Redis
    DATABASE_URL: str = "sqlite:///./ai_navigation.db"
    REDIS_URL: str = ""

    # Client-side visibility flags only
    PUBLIC_CESIUM_CONFIGURED: bool = False

    # Security & Rate Limiting
    RATE_LIMIT_REQUESTS_PER_MINUTE: int = 120
    API_AUTH_TOKEN: str = ""
    HTTP_TIMEOUT_SECONDS: float = 15.0

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def is_groq_configured(self) -> bool:
        return bool(self.GROQ_API_KEY and self.GROQ_API_KEY.strip())

    @property
    def is_geoapify_configured(self) -> bool:
        return bool(self.GEOAPIFY_API_KEY and self.GEOAPIFY_API_KEY.strip())

    @property
    def is_mapillary_configured(self) -> bool:
        return bool(self.MAPILLARY_ACCESS_TOKEN and self.MAPILLARY_ACCESS_TOKEN.strip())


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached Settings instance."""
    return Settings()
