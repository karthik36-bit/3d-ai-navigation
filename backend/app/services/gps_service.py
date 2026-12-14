import math
from dataclasses import dataclass
from typing import List, Optional, Tuple

EARTH_RADIUS_M = 6_371_000.0
MAX_PLAUSIBLE_SPEED_MPS = 120.0  # ~432 km/h upper bound to filter invalid GPS jumps


@dataclass
class GpsFix:
    lat: float
    lon: float
    timestamp_s: float
    accuracy_m: Optional[float] = None


def haversine_distance_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Compute great-circle distance in meters between two WGS84 coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lam = math.radians(lon2 - lon1)

    a = math.sin(d_phi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(d_lam / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(max(0.0, 1.0 - a)))
    return EARTH_RADIUS_M * c


def point_to_segment_distance_m(
    lat: float,
    lon: float,
    lat1: float,
    lon1: float,
    lat2: float,
    lon2: float,
) -> float:
    """Compute approximate planar distance in meters from point (lat, lon) to segment AB."""
    ref_lat = math.radians((lat1 + lat2 + lat) / 3.0)
    cos_lat = max(0.01, math.cos(ref_lat))

    def to_xy(p_lat: float, p_lon: float) -> Tuple[float, float]:
        x = math.radians(p_lon) * EARTH_RADIUS_M * cos_lat
        y = math.radians(p_lat) * EARTH_RADIUS_M
        return x, y

    px, py = to_xy(lat, lon)
    ax, ay = to_xy(lat1, lon1)
    bx, by = to_xy(lat2, lon2)

    dx = bx - ax
    dy = by - ay
    seg_len_sq = dx * dx + dy * dy
    if seg_len_sq <= 1e-9:
        return math.hypot(px - ax, py - ay)

    t = ((px - ax) * dx + (py - ay) * dy) / seg_len_sq
    t = max(0.0, min(1.0, t))
    proj_x = ax + t * dx
    proj_y = ay + t * dy
    return math.hypot(px - proj_x, py - proj_y)


def distance_to_polyline_m(lat: float, lon: float, coordinates: List[List[float]]) -> Tuple[float, int]:
    """
    Return (minimum distance in meters, closest vertex index) from (lat, lon)
    to a GeoJSON LineString coordinate array [[lon, lat], ...].
    """
    if not coordinates:
        return float("inf"), 0
    if len(coordinates) == 1:
        c_lon, c_lat = coordinates[0][0], coordinates[0][1]
        return haversine_distance_m(lat, lon, c_lat, c_lon), 0

    best_dist = float("inf")
    best_idx = 0
    for idx in range(len(coordinates) - 1):
        lon1, lat1 = coordinates[idx][0], coordinates[idx][1]
        lon2, lat2 = coordinates[idx + 1][0], coordinates[idx + 1][1]
        dist = point_to_segment_distance_m(lat, lon, lat1, lon1, lat2, lon2)
        if dist < best_dist:
            best_dist = dist
            best_idx = idx
    return best_dist, best_idx


def is_valid_gps_jump(prev_fix: Optional[GpsFix], new_fix: GpsFix) -> bool:
    """Reject impossible coordinate jumps while allowing normal GPS accuracy jitter."""
    if not (-90.0 <= new_fix.lat <= 90.0 and -180.0 <= new_fix.lon <= 180.0):
        return False
    if prev_fix is None:
        return True

    dt = new_fix.timestamp_s - prev_fix.timestamp_s
    if dt <= 0:
        return True

    dist_m = haversine_distance_m(prev_fix.lat, prev_fix.lon, new_fix.lat, new_fix.lon)
    combined_accuracy = (prev_fix.accuracy_m or 20.0) + (new_fix.accuracy_m or 20.0)
    # Allow jumps within combined reported GPS uncertainty
    if dist_m <= max(50.0, combined_accuracy * 1.5):
        return True

    implied_speed = dist_m / dt
    return implied_speed <= MAX_PLAUSIBLE_SPEED_MPS
