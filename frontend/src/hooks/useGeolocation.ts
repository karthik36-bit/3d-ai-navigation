import { useCallback, useEffect, useRef } from "react";
import {
  clearWatchPosition,
  filterGpsFix,
  isGeolocationSupported,
  mapGeolocationError,
  startWatchPosition,
} from "@/services/gpsService";
import { useNavStore } from "@/stores/useNavStore";
import type { GpsFix } from "@/types/navigation";

const SIGNAL_TIMEOUT_MS = 25_000;
const MIN_DISPATCH_INTERVAL_MS = 1_000;

export function useGeolocation() {
  const watchIdRef = useRef<number | null>(null);
  const signalTimerRef = useRef<number | null>(null);
  const lastAcceptedFixRef = useRef<GpsFix | null>(null);
  const lastDispatchTsRef = useRef<number>(0);

  const gpsStatus = useNavStore((s) => s.gpsStatus);
  const gpsError = useNavStore((s) => s.gpsError);
  const setGpsStatus = useNavStore((s) => s.setGpsStatus);
  const setCurrentFix = useNavStore((s) => s.setCurrentFix);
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
    clearWatchPosition(watchIdRef.current);
    watchIdRef.current = null;
    clearTimers();
    setGpsStatus("idle", null);
  }, [clearTimers, setGpsStatus]);

  const applyAcceptedFix = useCallback(
    (fix: GpsFix) => {
      setGpsStatus("active", null);
      setCurrentFix(fix);

      const state = useNavStore.getState();
      // Only sync origin when the user is in "My Current Location" mode; never overwrite manual origin
      if (state.originMode === "my_location") {
        state.setSelectedOrigin({
          label: "My Current Location",
          coord: { lat: fix.lat, lon: fix.lon },
        });
      }

      if (state.followUser) {
        flyTo(fix.lat, fix.lon);
      }
    },
    [flyTo, setCurrentFix, setGpsStatus]
  );

  const startTracking = useCallback(() => {
    if (!isGeolocationSupported()) {
      setGpsStatus("unsupported", "Browser Geolocation API is not supported on this device.");
      return;
    }
    if (watchIdRef.current !== null) return;

    setGpsStatus("requesting", null);
    armSignalWatchdog();

    watchIdRef.current = startWatchPosition(
      (fix) => {
        const now = Date.now();
        const check = filterGpsFix(lastAcceptedFixRef.current, fix);
        if (!check.accepted) {
          return;
        }

        armSignalWatchdog();
        lastAcceptedFixRef.current = fix;

        if (now - lastDispatchTsRef.current < MIN_DISPATCH_INTERVAL_MS) {
          return;
        }
        lastDispatchTsRef.current = now;
        applyAcceptedFix(fix);
      },
      (err) => {
        clearTimers();
        const mapped = mapGeolocationError(err);
        setGpsStatus(mapped.status, mapped.message);
        if (mapped.stopWatching && watchIdRef.current !== null) {
          clearWatchPosition(watchIdRef.current);
          watchIdRef.current = null;
        }
      }
    );
  }, [applyAcceptedFix, armSignalWatchdog, clearTimers, setGpsStatus]);

  const requestCurrentLocation = useCallback((): Promise<GpsFix> => {
    const existingFix = useNavStore.getState().currentFix;
    if (existingFix) {
      if (useNavStore.getState().originMode === "my_location") {
        useNavStore.getState().setSelectedOrigin({
          label: "My Current Location",
          coord: { lat: existingFix.lat, lon: existingFix.lon },
        });
      }
      return Promise.resolve(existingFix);
    }

    if (!isGeolocationSupported()) {
      const msg = "Browser Geolocation API is not supported on this device.";
      setGpsStatus("unsupported", msg);
      return Promise.reject(new Error(msg));
    }

    // Reset prior denied/signal_lost state when user explicitly retries
    if (watchIdRef.current === null) {
      lastDispatchTsRef.current = 0;
    }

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
          finish(new Error(state.gpsError || "Location permission denied."));
        }
      };
      unsubscribe = useNavStore.subscribe((state) => handleState(state));
      timeoutId = window.setTimeout(
        () => finish(new Error("Could not acquire a GPS fix. Check location permissions or enter a starting address.")),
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
  }, [setGpsStatus, startTracking]);

  useEffect(() => {
    return () => {
      clearWatchPosition(watchIdRef.current);
      watchIdRef.current = null;
      clearTimers();
    };
  }, [clearTimers]);

  return {
    gpsStatus,
    gpsError,
    startTracking,
    requestCurrentLocation,
    stopTracking,
  };
}
