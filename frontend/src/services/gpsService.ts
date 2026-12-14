import type { GpsFix, GpsTrackingStatus } from "@/types/navigation";
import { isValidGpsFix } from "@/utils/geo";

// Re-export geocoding helpers for backward compatibility with existing imports
export {
  reverseGeocode,
  searchLocations,
  type GeocodeSearchResponse,
} from "@/services/geocodingService";

export const MAX_ACCEPTABLE_GPS_ACCURACY_M = 5_000;

export const BACKGROUND_GPS_LIMITATION_NOTE =
  "Background GPS tracking may be limited or paused by mobile browsers when the screen locks or the tab is backgrounded.";

export interface GpsErrorMapping {
  status: GpsTrackingStatus;
  message: string;
  stopWatching: boolean;
}

export function isGeolocationSupported(): boolean {
  return typeof navigator !== "undefined" && "geolocation" in navigator;
}

export function positionToGpsFix(position: GeolocationPosition): GpsFix {
  return {
    lat: position.coords.latitude,
    lon: position.coords.longitude,
    accuracy: Number.isFinite(position.coords.accuracy) ? position.coords.accuracy : 0,
    speed:
      position.coords.speed != null && Number.isFinite(position.coords.speed)
        ? position.coords.speed
        : null,
    heading:
      position.coords.heading != null && Number.isFinite(position.coords.heading)
        ? position.coords.heading
        : null,
    timestamp: position.timestamp || Date.now(),
  };
}

export function filterGpsFix(
  prev: GpsFix | null,
  next: GpsFix
): { accepted: boolean; reason?: string } {
  if (
    !Number.isFinite(next.lat) ||
    !Number.isFinite(next.lon) ||
    next.lat < -90 ||
    next.lat > 90 ||
    next.lon < -180 ||
    next.lon > 180
  ) {
    return { accepted: false, reason: "Invalid GPS coordinates received." };
  }

  if (Number.isFinite(next.accuracy) && next.accuracy > MAX_ACCEPTABLE_GPS_ACCURACY_M) {
    return {
      accepted: false,
      reason: `Ignored low-accuracy GPS reading (±${Math.round(next.accuracy)}m).`,
    };
  }

  if (!isValidGpsFix(prev, next)) {
    return { accepted: false, reason: "Filtered implausible GPS position jump." };
  }

  return { accepted: true };
}

export function mapGeolocationError(err: GeolocationPositionError): GpsErrorMapping {
  if (err.code === err.PERMISSION_DENIED) {
    return {
      status: "denied",
      message:
        "Location permission denied. Allow location access in your browser or enter a starting address manually.",
      stopWatching: true,
    };
  }
  if (err.code === err.POSITION_UNAVAILABLE) {
    return {
      status: "signal_lost",
      message:
        "GPS position is currently unavailable. Check device location services or enter a starting address.",
      stopWatching: false,
    };
  }
  return {
    status: "signal_lost",
    message:
      "GPS signal timed out while acquiring fix. Retrying, or enter a starting address manually.",
    stopWatching: false,
  };
}

export function startWatchPosition(
  onFix: (fix: GpsFix) => void,
  onError: (err: GeolocationPositionError) => void,
  options: PositionOptions = {
    enableHighAccuracy: true,
    maximumAge: 3000,
    timeout: 15000,
  }
): number | null {
  if (!isGeolocationSupported()) return null;
  return navigator.geolocation.watchPosition(
    (pos) => onFix(positionToGpsFix(pos)),
    onError,
    options
  );
}

export function clearWatchPosition(watchId: number | null): void {
  if (watchId !== null && isGeolocationSupported()) {
    navigator.geolocation.clearWatch(watchId);
  }
}

export function getCurrentPositionOnce(
  options: PositionOptions = {
    enableHighAccuracy: true,
    maximumAge: 3000,
    timeout: 15000,
  }
): Promise<GpsFix> {
  return new Promise((resolve, reject) => {
    if (!isGeolocationSupported()) {
      reject(new Error("Browser Geolocation API is not supported on this device."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve(positionToGpsFix(pos)),
      (err) => reject(new Error(mapGeolocationError(err).message)),
      options
    );
  });
}
