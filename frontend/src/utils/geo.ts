import type { GpsFix } from "@/types/navigation";

const EARTH_RADIUS_M = 6_371_000;
const MAX_PLAUSIBLE_SPEED_MPS = 120;

export function haversineDistanceM(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dPhi = toRad(lat2 - lat1);
  const dLam = toRad(lon2 - lon1);

  const a =
    Math.sin(dPhi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLam / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return EARTH_RADIUS_M * c;
}

export function isValidGpsFix(prev: GpsFix | null, next: GpsFix): boolean {
  if (
    !Number.isFinite(next.lat) ||
    !Number.isFinite(next.lon) ||
    next.lat < -90 ||
    next.lat > 90 ||
    next.lon < -180 ||
    next.lon > 180
  ) {
    return false;
  }
  if (!prev) return true;
  const dtSec = (next.timestamp - prev.timestamp) / 1000;
  if (dtSec <= 0) return true;
  const distM = haversineDistanceM(prev.lat, prev.lon, next.lat, next.lon);
  const uncertainty = (prev.accuracy || 20) + (next.accuracy || 20);
  if (distM <= Math.max(50, uncertainty * 1.5)) return true;
  return distM / dtSec <= MAX_PLAUSIBLE_SPEED_MPS;
}

export function distanceToLineStringM(
  lat: number,
  lon: number,
  coordinates: [number, number][]
): number {
  if (!coordinates.length) return Infinity;
  if (coordinates.length === 1) {
    return haversineDistanceM(lat, lon, coordinates[0][1], coordinates[0][0]);
  }
  const cosLat = Math.max(0.01, Math.cos((lat * Math.PI) / 180));
  const toXY = (pLat: number, pLon: number): [number, number] => [
    ((pLon * Math.PI) / 180) * EARTH_RADIUS_M * cosLat,
    ((pLat * Math.PI) / 180) * EARTH_RADIUS_M,
  ];
  const [px, py] = toXY(lat, lon);
  let best = Infinity;

  for (let i = 0; i < coordinates.length - 1; i++) {
    const [ax, ay] = toXY(coordinates[i][1], coordinates[i][0]);
    const [bx, by] = toXY(coordinates[i + 1][1], coordinates[i + 1][0]);
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    const t =
      lenSq <= 1e-9
        ? 0
        : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    const dist = Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
    if (dist < best) best = dist;
  }
  return best;
}
