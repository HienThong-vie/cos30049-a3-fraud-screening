"""Application settings loaded from environment variables and an optional ``.env`` file.

Every value has a safe local default so the API starts without any configuration. Deployments
override them through the environment (see ``.env.example``).
"""

from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed runtime settings for the API.

    Attributes:
        app_name: Title shown in the OpenAPI docs.
        app_version: Version string shown in the OpenAPI docs.
        cors_origins: Comma-separated list of browser origins allowed to call the API.
        fraudlm_enabled: Turns the optional language-model chat on; off by default (decision D4).
        fraudlm_dir: Folder holding ``pretrained/<size>/model.safetensors`` and ``<run>/lora_adapter.pt``.
            Kept outside the git repo (for example ``../.models/fraudlm``); empty means not configured.
        fraudlm_run: Adapter run folder inside ``fraudlm_dir``; run 1 is the evaluated adapter (D11).
        fraudlm_time_limit_s: Longest a single chat generation may run before the template is used.
        fraudlm_threads: PyTorch CPU threads for generation; 0 keeps PyTorch's default.
        fraudlm_max_new_tokens: Cap on generated tokens (the trained answers are 40 to 120 tokens; at about
            0.5 s per token on an 8-core CPU, 120 tokens fit in the 60 s limit).
        log_level: Python logging level name for the service logger.
    """

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Bank Account Opening Fraud Screening API"
    app_version: str = "0.1.0"
    # Kept as a plain string because list values in env files would otherwise need JSON syntax.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    fraudlm_enabled: bool = False
    fraudlm_dir: str = ""
    fraudlm_run: str = "xl_r16_v1"
    fraudlm_time_limit_s: float = Field(default=60.0, gt=0, le=600)
    fraudlm_threads: int = Field(default=0, ge=0, le=64)
    fraudlm_max_new_tokens: int = Field(default=120, ge=16, le=400)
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
