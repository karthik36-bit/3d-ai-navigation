import logging
import time
from collections import defaultdict, deque
from threading import Lock
from typing import Deque, Dict, Optional

from fastapi import Header, HTTPException, Request, status
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse, Response

from app.core.config import get_settings

logger = logging.getLogger(__name__)


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding window rate limiter with optional Redis backing."""

    def __init__(self, max_requests_per_minute: int = 120) -> None:
        self.max_requests = max(1, max_requests_per_minute)
        self.window_seconds = 60.0
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = Lock()
        self._redis = None
        settings = get_settings()
        if settings.REDIS_URL:
            try:
                import redis

                self._redis = redis.Redis.from_url(settings.REDIS_URL, socket_connect_timeout=1.5)
                self._redis.ping()
                logger.info("Rate limiter connected to Redis.")
            except Exception as exc:
                logger.warning("Redis unavailable (%s); using in-memory rate limiter.", exc)
                self._redis = None

    def is_allowed(self, client_key: str) -> tuple[bool, int]:
        """Check whether the client is under the per-minute request quota."""
        now = time.time()
        if self._redis is not None:
            try:
                redis_key = f"ratelimit:{client_key}:{int(now // 60)}"
                count = self._redis.incr(redis_key)
                if count == 1:
                    self._redis.expire(redis_key, 65)
                remaining = max(0, self.max_requests - int(count))
                return count <= self.max_requests, remaining
            except Exception:
                pass

        with self._lock:
            q = self._hits[client_key]
            cutoff = now - self.window_seconds
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                return False, 0
            q.append(now)
            return True, max(0, self.max_requests - len(q))


rate_limiter = SlidingWindowRateLimiter(get_settings().RATE_LIMIT_REQUESTS_PER_MINUTE)


class SecurityAndRateLimitMiddleware(BaseHTTPMiddleware):
    """Applies security headers and sliding-window API rate limiting."""

    async def dispatch(self, request: Request, call_next) -> Response:
        # Skip rate limiting for health/docs/websocket upgrade probes
        path = request.url.path
        if path in {"/api/health", "/docs", "/openapi.json", "/ws"}:
            response = await call_next(request)
            return self._add_security_headers(response)

        client_ip = request.client.host if request.client else "unknown"
        allowed, remaining = rate_limiter.is_allowed(client_ip)
        if not allowed:
            return JSONResponse(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                content={
                    "detail": "Rate limit exceeded. Please wait before making additional requests.",
                    "error_code": "RATE_LIMIT_EXCEEDED",
                },
                headers={"Retry-After": "60", "X-RateLimit-Remaining": "0"},
            )

        response = await call_next(request)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        return self._add_security_headers(response)

    @staticmethod
    def _add_security_headers(response: Response) -> Response:
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        return response


def verify_optional_api_token(authorization: Optional[str] = Header(default=None)) -> None:
    """Enforce bearer token authentication only when API_AUTH_TOKEN is configured."""
    settings = get_settings()
    if not settings.API_AUTH_TOKEN:
        return
    expected = f"Bearer {settings.API_AUTH_TOKEN}"
    if authorization != expected:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing API authorization token.",
        )
