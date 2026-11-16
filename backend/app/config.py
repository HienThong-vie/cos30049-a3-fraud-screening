"""Application settings loaded from environment variables and an optional ``.env`` file.

Every value has a safe local default so the API starts without any configuration. Deployments
override them through the environment (see ``.env.example``).
"""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed runtime settings for the API.

    Attributes:
        app_name: Title shown in the OpenAPI docs.
        app_version: Version string shown in the OpenAPI docs.
        cors_origins: Comma-separated list of browser origins allowed to call the API.
        fraudlm_enabled: Turns the optional language-model chat on; off by default (decision D4).
        log_level: Python logging level name for the service logger.
    """

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Bank Account Opening Fraud Screening API"
    app_version: str = "0.1.0"
    # Kept as a plain string because list values in env files would otherwise need JSON syntax.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    fraudlm_enabled: bool = False
    log_level: str = "INFO"

    @property
    def cors_origin_list(self) -> list[str]:
        """Split ``cors_origins`` into a clean list.

        Returns:
            The configured origins with surrounding spaces and empty entries removed.
        """
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    """Build the settings once and reuse them for the life of the process.

    Returns:
        The cached ``Settings`` instance.
    """
    return Settings()
