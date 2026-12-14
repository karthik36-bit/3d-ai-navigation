import httpx

from app.core.config import get_settings


def create_async_client(timeout_seconds: float | None = None) -> httpx.AsyncClient:
    """Create a configured httpx.AsyncClient with standard headers and timeouts."""
    settings = get_settings()
    timeout = timeout_seconds or settings.HTTP_TIMEOUT_SECONDS
    return httpx.AsyncClient(
        timeout=httpx.Timeout(timeout, connect=8.0),
        headers={
            "User-Agent": "AI-Smart-3D-Navigation/1.0",
            "Accept": "application/json",
        },
        follow_redirects=True,
    )
