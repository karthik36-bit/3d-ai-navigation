from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.session import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class NavigationSession(Base):
    """Represents a user navigation session and optional active route."""

    __tablename__ = "navigation_sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_id: Mapped[str] = mapped_column(String(64), unique=True, index=True, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="idle", nullable=False)
    profile: Mapped[str] = mapped_column(String(16), default="driving", nullable=False)

    origin_lat: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    origin_lon: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    origin_label: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    dest_lat: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    dest_lon: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    dest_label: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    route_distance_m: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    route_duration_s: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    route_geometry_json: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    current_step_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    consent_save_history: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow)

    breadcrumbs: Mapped[list["GpsBreadcrumb"]] = relationship(
        "GpsBreadcrumb",
        back_populates="session",
        cascade="all, delete-orphan",
    )


class GpsBreadcrumb(Base):
    """Stores filtered GPS fixes ONLY when the user has explicitly consented."""

    __tablename__ = "gps_breadcrumbs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    session_ref_id: Mapped[int] = mapped_column(ForeignKey("navigation_sessions.id"), index=True)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lon: Mapped[float] = mapped_column(Float, nullable=False)
    accuracy_m: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    speed_mps: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    heading_deg: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    session: Mapped[NavigationSession] = relationship("NavigationSession", back_populates="breadcrumbs")
