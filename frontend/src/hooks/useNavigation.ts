import { useCallback, useEffect, useRef } from "react";
import { getWebSocketUrl } from "@/services/apiClient";
import {
  calculateRoute,
  startNavigationSession,
  stopNavigationSession,
  updateNavigationTelemetry,
} from "@/services/routeService";
import { useNavStore } from "@/stores/useNavStore";
import type { Coordinate, RouteProfile } from "@/types/navigation";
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
  const selectedOrigin = useNavStore((s) => s.selectedOrigin);
  const selectedDestination = useNavStore((s) => s.selectedDestination);
  const travelProfile = useNavStore((s) => s.travelProfile);
  const navigationSessionId = useNavStore((s) => s.navigationSessionId);
  const navigationStatus = useNavStore((s) => s.navigationStatus);
  const consentSaveHistory = useNavStore((s) => s.consentSaveHistory);
  const language = useNavStore((s) => s.language);
  const voiceMuted = useNavStore((s) => s.voiceMuted);
  const mapConfig = useNavStore((s) => s.mapConfig);

  const setRoutes = useNavStore((s) => s.setRoutes);
  const setNavigationState = useNavStore((s) => s.setNavigationState);
  const resetNavigation = useNavStore((s) => s.resetNavigation);
  const flyTo = useNavStore((s) => s.flyTo);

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
    if (selectedOrigin) return selectedOrigin.coord;
    if (currentFix) return { lat: currentFix.lat, lon: currentFix.lon };
    return mapConfig?.default_center ?? null;
  }, [currentFix, mapConfig?.default_center, selectedOrigin]);

  const planRoute = useCallback(
    async (dest?: { label: string; coord: Coordinate }, profileOverride?: RouteProfile) => {
      const target = dest ?? selectedDestination;
      const origin = getEffectiveOrigin();
      if (!target || !origin) {
        setNavigationState({
          navigationError: "Select a destination and enable GPS (or set a starting location) first.",
        });
        return;
      }
      const profile = profileOverride ?? travelProfile;
      setNavigationState({ navigationError: null });
      try {
        const res = await calculateRoute(origin, target.coord, profile, true);
        setRoutes(res.route, res.alternatives);
        setNavigationState({
          selectedDestination: target,
          navigationStatus: "preview",
          navigationError: null,
        });
        flyTo(target.coord.lat, target.coord.lon, 14);
      } catch (err) {
        setNavigationState({
          navigationError: err instanceof Error ? err.message : "Failed to compute route.",
        });
      }
    },
    [flyTo, getEffectiveOrigin, selectedDestination, setNavigationState, setRoutes, travelProfile]
  );

  const confirmAndStartNavigation = useCallback(async () => {
    const origin = getEffectiveOrigin();
    if (!origin || !selectedDestination) {
      setNavigationState({ navigationError: "Destination and starting location are required." });
      return;
    }
    try {
      const res = await startNavigationSession({
        origin,
        destination: selectedDestination.coord,
        profile: travelProfile,
        originLabel: selectedOrigin?.label ?? "Current GPS",
        destinationLabel: selectedDestination.label,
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
  }, [
    consentSaveHistory,
    getEffectiveOrigin,
    language,
    selectedDestination,
    selectedOrigin?.label,
    setNavigationState,
    setRoutes,
    travelProfile,
    voiceMuted,
  ]);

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
    confirmAndStartNavigation,
    stopNavigation,
    getEffectiveOrigin,
  };
}
