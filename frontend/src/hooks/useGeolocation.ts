import { useCallback, useEffect, useRef } from "react";
import { useNavStore } from "@/stores/useNavStore";
import type { GpsFix } from "@/types/navigation";
import { isValidGpsFix } from "@/utils/geo";

const SIGNAL_TIMEOUT_MS = 25_000;
const MIN_DISPATCH_INTERVAL_MS = 1_000;

export function useGeolocation() {
  const watchIdRef = useRef<number | null>(null);
  const signalTimerRef = useRef<number | null>(null);
  const lastAcceptedFixRef = useRef<GpsFix | null>(null);
  const lastDispatchTsRef = useRef<number>(0);

  const gpsStatus = useNavStore((s) => s.gpsStatus);
  const setGpsStatus = useNavStore((s) => s.setGpsStatus);
  const setCurrentFix = useNavStore((s) => s.setCurrentFix);
  const followUser = useNavStore((s) => s.followUser);
  const flyTo = useNavStore((s) => s.flyTo);

  const clearTimers = useCallback(() => {
    if (signalTimerRef.current !== null) {
      window.clearTimeout(signalTimerRef.current);
      signalTimerRef.current = null;
    }
  }, []);

  const armSignalWatchdog = useCallback(() => {
    clearTimers();
    signalTimerRef.current = window.setTimeout(() => {
      const current = useNavStore.getState().gpsStatus;
      if (current === "active" || current === "requesting") {
        setGpsStatus("signal_lost", "No recent GPS signal received.");
      }
    }, SIGNAL_TIMEOUT_MS);
  }, [clearTimers, setGpsStatus]);

  const stopTracking = useCallback(() => {
    if (watchIdRef.current !== null && "geolocation" in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    clearTimers();
    setGpsStatus("idle", null);
  }, [clearTimers, setGpsStatus]);

  const startTracking = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setGpsStatus("unsupported", "Browser Geolocation API is not supported on this device.");
      return;
    }
    if (watchIdRef.current !== null) return;

    setGpsStatus("requesting", null);
    armSignalWatchdog();

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const now = Date.now();
        const fix: GpsFix = {
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          accuracy: position.coords.accuracy,
          speed: position.coords.speed,
          heading: position.coords.heading,
          timestamp: position.timestamp || now,
        };

        if (!isValidGpsFix(lastAcceptedFixRef.current, fix)) {
          return;
        }

        armSignalWatchdog();
        lastAcceptedFixRef.current = fix;

        if (now - lastDispatchTsRef.current < MIN_DISPATCH_INTERVAL_MS) {
          return;
        }
        lastDispatchTsRef.current = now;

        setGpsStatus("active", null);
        setCurrentFix(fix);
        if (followUser) {
          flyTo(fix.lat, fix.lon);
        }
      },
      (err) => {
        clearTimers();
        if (err.code === err.PERMISSION_DENIED) {
          setGpsStatus("denied", "Location permission denied. Enable GPS permission in browser settings.");
          if (watchIdRef.current !== null) {
            navigator.geolocation.clearWatch(watchIdRef.current);
            watchIdRef.current = null;
          }
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGpsStatus("signal_lost", "GPS position unavailable.");
        } else {
          setGpsStatus("signal_lost", "GPS signal timed out while acquiring fix.");
        }
      },
      {
        enableHighAccuracy: true,
        maximumAge: 3000,
        timeout: 15000,
      }
    );
  }, [armSignalWatchdog, clearTimers, flyTo, followUser, setCurrentFix, setGpsStatus]);

  const requestCurrentLocation = useCallback((): Promise<GpsFix> => {
    const existingFix = useNavStore.getState().currentFix;
    if (existingFix) return Promise.resolve(existingFix);

    return new Promise((resolve, reject) => {
      let timeoutId = 0;
      let settled = false;
      let unsubscribe = () => {};
      const finish = (error?: Error, fix?: GpsFix) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        unsubscribe();
        if (error) reject(error);
        else if (fix) resolve(fix);
      };
      const handleState = (state: ReturnType<typeof useNavStore.getState>) => {
        if (state.currentFix) {
          finish(undefined, state.currentFix);
        } else if (state.gpsStatus === "denied" || state.gpsStatus === "unsupported") {
          finish(new Error(state.gpsError || "Location permission is required for nearby search."));
        }
      };
      unsubscribe = useNavStore.subscribe((state) => handleState(state));
      timeoutId = window.setTimeout(
        () => finish(new Error("Could not get a GPS fix. Enable location services and try again.")),
        20_000
      );
      try {
        startTracking();
        handleState(useNavStore.getState());
      } catch (error) {
        finish(
          error instanceof Error
            ? error
            : new Error("Could not request the browser's current location.")
        );
      }
    });
  }, [startTracking]);

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && "geolocation" in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      clearTimers();
    };
  }, [clearTimers]);

  return {
    gpsStatus,
    startTracking,
    requestCurrentLocation,
    stopTracking,
  };
}
