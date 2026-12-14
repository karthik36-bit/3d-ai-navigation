import { useCallback, useEffect, useRef } from "react";
import { getWebSocketUrl } from "@/services/apiClient";
import {
  calculateRoute,
  startNavigationSession,
  stopNavigationSession,
  updateNavigationTelemetry,
} from "@/services/routeService";
import { useNavStore } from "@/stores/useNavStore";
import type { Coordinate, LocationSelection, RouteProfile } from "@/types/navigation";
import { haversineDistanceM } from "@/utils/geo";

export function speakText(text: string, language: "en" | "ta", muted: boolean) {
  if (muted || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === "ta" ? "ta-IN" : "en-US";
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.find((v) =>
      v.lang.toLowerCase().startsWith(language === "ta" ? "ta" : "en")
    );
    if (preferred) utterance.voice = preferred;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on restricted browsers
  }
}

export function useNavigation() {
  const lastTelemetryRef = useRef<{ lat: number; lon: number; ts: number } | null>(null);
  const lastSpokenInstructionRef = useRef<string | null>(null);

  const currentFix = useNavStore((s) => s.currentFix);
  const originMode = useNavStore((s) => s.originMode);
  const selectedOrigin = useNavStore((s) => s.selectedOrigin);
  const selectedDestination = useNavStore((s) => s.selectedDestination);
  const travelProfile = useNavStore((s) => s.travelProfile);
  const navigationSessionId = useNavStore((s) => s.navigationSessionId);
  const navigationStatus = useNavStore((s) => s.navigationStatus);
  const consentSaveHistory = useNavStore((s) => s.consentSaveHistory);
  const language = useNavStore((s) => s.language);
  const voiceMuted = useNavStore((s) => s.voiceMuted);

  const setRoutes = useNavStore((s) => s.setRoutes);
  const setNavigationState = useNavStore((s) => s.setNavigationState);
  const resetNavigation = useNavStore((s) => s.resetNavigation);

  // WebSocket listener for real-time server events
  useEffect(() => {
    let ws: WebSocket | null = null;
    let closed = false;
    try {
      ws = new WebSocket(getWebSocketUrl());
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg?.type === "navigation_rerouted" && msg.payload?.route) {
            setNavigationState({
              primaryRoute: msg.payload.route,
              deviationDetected: true,
              navigationStatus: "rerouted",
            });
          }
        } catch {
          // Ignore malformed ws messages
        }
      };
    } catch {
      // Ignore WS connection failures in offline/test envs
    }
    return () => {
      closed = true;
      if (ws && !closed) ws.close();
      ws?.close();
    };
  }, [setNavigationState]);

  const getEffectiveOrigin = useCallback((): Coordinate | null => {
    const state = useNavStore.getState();
    if (state.originMode === "my_location") {
      return state.currentFix
        ? { lat: state.currentFix.lat, lon: state.currentFix.lon }
        : null;
    }
    return state.selectedOrigin?.coord ?? null;
  }, []);

  const planRoute = useCallback(
    async (
      dest?: LocationSelection,
      profileOverride?: RouteProfile,
      originOverride?: LocationSelection
    ) => {
      const state = useNavStore.getState();
      const target = dest ?? state.selectedDestination;
      const origin =
        originOverride?.coord ??
        (state.originMode === "my_location"
          ? state.currentFix
            ? { lat: state.currentFix.lat, lon: state.currentFix.lon }
            : null
          : state.selectedOrigin?.coord ?? null);

      if (!target) {
        setNavigationState({
          navigationError: "Select a destination first.",
        });
        return;
      }
      if (!origin) {
        const msg =
          state.originMode === "my_location"
            ? state.gpsError ||
              "Current GPS location is unavailable. Grant GPS permission or enter a starting address."
            : "Select or enter a valid starting position first.";
        setNavigationState({ navigationError: msg });
        return;
      }

      const profile = profileOverride ?? state.travelProfile;
      setNavigationState({ navigationError: null });
      try {
        const res = await calculateRoute(origin, target.coord, profile, true);
        setRoutes(res.route, res.alternatives);
        setNavigationState({
          selectedDestination: target,
          navigationStatus: "preview",
          navigationError: null,
        });
      } catch (err) {
        setNavigationState({
          navigationError: err instanceof Error ? err.message : "Failed to compute route.",
        });
      }
    },
    [setNavigationState, setRoutes]
  );

  const swapLocations = useCallback(async () => {
    const state = useNavStore.getState();
    const effectiveOrigin: LocationSelection | null =
      state.originMode === "my_location"
        ? state.currentFix
          ? {
              label: "My Current Location",
              coord: { lat: state.currentFix.lat, lon: state.currentFix.lon },
            }
          : state.selectedOrigin
        : state.selectedOrigin;

    const prevDest = state.selectedDestination;

    state.swapOriginAndDestination();

    // Recalculate only when both swapped positions are valid
    if (prevDest && effectiveOrigin) {
      await planRoute(effectiveOrigin, state.travelProfile, prevDest);
    } else {
      setRoutes(null, []);
      setNavigationState({ navigationStatus: "idle", navigationError: null });
    }
  }, [planRoute, setNavigationState, setRoutes]);

  const confirmAndStartNavigation = useCallback(async () => {
    const state = useNavStore.getState();
    const origin = getEffectiveOrigin();
    const dest = state.selectedDestination;
    if (!origin || !dest) {
      setNavigationState({
        navigationError: "Both a valid starting position and destination are required.",
      });
      return;
    }
    const originLabel =
      state.originMode === "my_location"
        ? "My Current Location"
        : state.selectedOrigin?.label ?? "Starting Position";

    try {
      const res = await startNavigationSession({
        origin,
        destination: dest.coord,
        profile: state.travelProfile,
        originLabel,
        destinationLabel: dest.label,
        confirmed: true,
        consentSaveHistory,
      });
      if (res.route) {
        setRoutes(res.route, useNavStore.getState().alternativeRoutes);
      }
      setNavigationState({
        navigationSessionId: res.session_id,
        navigationStatus: res.status,
        currentStepIndex: res.current_step_index,
        nextInstruction: res.next_instruction,
        remainingDistanceM: res.remaining_distance_m,
        remainingDurationS: res.remaining_duration_s,
        navigationError: null,
      });
      if (res.next_instruction) {
        lastSpokenInstructionRef.current = res.next_instruction.instruction;
        speakText(res.next_instruction.instruction, language, voiceMuted);
      }
    } catch (err) {
      setNavigationState({
        navigationError: err instanceof Error ? err.message : "Failed to start navigation.",
      });
    }
  }, [consentSaveHistory, getEffectiveOrigin, language, setNavigationState, setRoutes, voiceMuted]);

  const stopNavigation = useCallback(async () => {
    if (navigationSessionId) {
      try {
        await stopNavigationSession(navigationSessionId);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to stop navigation.";
        setNavigationState({ navigationError: message });
        throw new Error(message);
      }
    }
    lastSpokenInstructionRef.current = null;
    resetNavigation();
  }, [navigationSessionId, resetNavigation, setNavigationState]);

  // Send live GPS updates during active navigation for deviation detection and rerouting
  useEffect(() => {
    if (
      !currentFix ||
      !navigationSessionId ||
      (navigationStatus !== "navigating" && navigationStatus !== "rerouted")
    ) {
      return;
    }

    const now = Date.now();
    const last = lastTelemetryRef.current;
    if (last) {
      const dt = now - last.ts;
      const moved = haversineDistanceM(last.lat, last.lon, currentFix.lat, currentFix.lon);
      if (dt < 3500 && moved < 15) return;
    }
    lastTelemetryRef.current = { lat: currentFix.lat, lon: currentFix.lon, ts: now };

    updateNavigationTelemetry({
      sessionId: navigationSessionId,
      location: { lat: currentFix.lat, lon: currentFix.lon },
      accuracyM: currentFix.accuracy,
      speedMps: currentFix.speed,
      headingDeg: currentFix.heading,
    })
      .then((res) => {
        if (res.gps_filtered) return;
        setNavigationState({
          navigationStatus: res.status,
          primaryRoute: res.route ?? useNavStore.getState().primaryRoute,
          currentStepIndex: res.current_step_index,
          nextInstruction: res.next_instruction,
          remainingDistanceM: res.remaining_distance_m,
          remainingDurationS: res.remaining_duration_s,
          deviationDetected: res.deviation_detected,
          distanceFromRouteM: res.distance_from_route_m,
        });

        if (res.status === "rerouted") {
          const msg = "Off route detected. Recalculating route.";
          speakText(msg, language, voiceMuted);
        } else if (
          res.next_instruction &&
          res.next_instruction.instruction !== lastSpokenInstructionRef.current
        ) {
          lastSpokenInstructionRef.current = res.next_instruction.instruction;
          speakText(res.next_instruction.instruction, language, voiceMuted);
        }
      })
      .catch(() => {
        // Keep navigating locally if transient network error occurs
      });
  }, [currentFix, language, navigationSessionId, navigationStatus, setNavigationState, voiceMuted]);

  return {
    planRoute,
    swapLocations,
    confirmAndStartNavigation,
    stopNavigation,
    getEffectiveOrigin,
    originMode,
    selectedOrigin,
    selectedDestination,
    travelProfile,
  };
}
