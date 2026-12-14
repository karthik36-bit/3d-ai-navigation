import { useCallback, useState } from "react";
import { CheckCircle2, Send, Sparkles, Trash2, XCircle } from "lucide-react";
import { MessageList } from "@/components/assistant/MessageList";
import { VoiceAssistant } from "@/components/assistant/VoiceAssistant";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useVoiceAssistant } from "@/hooks/useVoiceAssistant";
import { sendAssistantChat } from "@/services/assistantService";
import { useNavStore } from "@/stores/useNavStore";
import type {
  GeocodingResult,
  ImagerySearchResponse,
  OriginMode,
  PlaceCategory,
  PlaceItem,
  RouteOption,
  RouteProfile,
  VisualizationMode,
} from "@/types/navigation";
import { formatDistance, formatDuration } from "@/utils/format";

const QUICK_PROMPTS = [
  "Navigate from Madurai to Coimbatore",
  "Find the nearest hospital",
  "Switch to 3D City mode",
  "Use walking mode",
];

export function AIChatPanel({
  onConfirmStartNavigation,
  onStopNavigation,
  onSelectDestination,
  onRequestLocation,
}: {
  onConfirmStartNavigation: () => Promise<void>;
  onStopNavigation: () => Promise<void>;
  onSelectDestination: (item: GeocodingResult) => void | Promise<void>;
  onRequestLocation: () => Promise<void>;
}) {
  const [input, setInput] = useState("");
  const [destinationCandidates, setDestinationCandidates] = useState<GeocodingResult[]>([]);

  const chatMessages = useNavStore((s) => s.chatMessages);
  const aiLoading = useNavStore((s) => s.aiLoading);
  const pendingConfirmation = useNavStore((s) => s.pendingConfirmation);
  const addChatMessage = useNavStore((s) => s.addChatMessage);
  const clearChat = useNavStore((s) => s.clearChat);
  const setAiLoading = useNavStore((s) => s.setAiLoading);
  const setPendingConfirmation = useNavStore((s) => s.setPendingConfirmation);

  const applyUiActions = useCallback(
    async (actions: Record<string, unknown>[]) => {
      const store = useNavStore.getState();
      for (const action of actions) {
        const type = action.type;
        if (type === "change_mode" && typeof action.mode === "string") {
          store.setVisualizationMode(action.mode as VisualizationMode);
        } else if (type === "change_travel_mode" && typeof action.profile === "string") {
          store.setTravelProfile(action.profile as RouteProfile);
        } else if (type === "set_origin") {
          const mode = (action.origin_mode as OriginMode) || "search";
          const origin = action.origin as { lat: number; lon: number } | undefined;
          const label = String(action.origin_label || "Starting Position");
          store.setOriginMode(mode);
          if (origin) {
            store.setSelectedOrigin({ label, coord: origin });
          }
        } else if (type === "set_destination") {
          const dest = action.destination as { lat: number; lon: number } | undefined;
          const label = String(action.destination_label || "Destination");
          if (dest) {
            store.setSelectedDestination({ label, coord: dest });
          }
        } else if (type === "swap_origin_destination") {
          const origin = action.origin as { lat: number; lon: number } | undefined;
          const dest = action.destination as { lat: number; lon: number } | undefined;
          const route = action.route as RouteOption | undefined;
          const alts = Array.isArray(action.alternatives)
            ? (action.alternatives as RouteOption[])
            : [];
          store.setOriginMode((action.origin_mode as OriginMode) || "search");
          if (origin) {
            store.setSelectedOrigin({
              label: String(action.origin_label || "Starting Position"),
              coord: origin,
            });
          }
          if (dest) {
            store.setSelectedDestination({
              label: String(action.destination_label || "Destination"),
              coord: dest,
            });
          }
          if (route) {
            store.setRoutes(route, alts);
            store.setNavigationState({ navigationStatus: "preview", navigationError: null });
          }
        } else if (type === "set_search_results" && Array.isArray(action.results)) {
          store.setSearchQuery(typeof action.query === "string" ? action.query : "");
          store.setSearchResults(action.results as GeocodingResult[]);
        } else if (type === "set_nearby_places" && Array.isArray(action.places)) {
          const places = action.places as PlaceItem[];
          store.setNearbyState({
            category: (action.category as PlaceCategory) || store.nearbyCategory,
            places,
            message: places.length ? null : "No nearby places found.",
          });
          if (places[0]) {
            store.flyTo(places[0].lat, places[0].lon, 14);
          }
        } else if (type === "preview_route" && action.route) {
          const route = action.route as RouteOption;
          const origin = action.origin as { lat: number; lon: number } | undefined;
          const dest = action.destination as { lat: number; lon: number } | undefined;
          const label = String(action.destination_label || route.summary);
          if (origin) {
            store.setOriginMode((action.origin_mode as OriginMode) || store.originMode);
            store.setSelectedOrigin({
              label: String(action.origin_label || "Starting Position"),
              coord: origin,
            });
          }
          if (dest) {
            store.setSelectedDestination({ label, coord: dest });
          }
          store.setTravelProfile(route.profile);
          const alts = Array.isArray(action.alternatives)
            ? (action.alternatives as RouteOption[])
            : [];
          store.setRoutes(route, alts);
          store.setNavigationState({ navigationStatus: "preview", navigationError: null });
        } else if (type === "set_alternative_routes" && Array.isArray(action.routes)) {
          const routes = action.routes as RouteOption[];
          if (routes.length) {
            store.setRoutes(routes[0], routes.slice(1));
          }
        } else if (type === "start_navigation" && action.route) {
          const route = action.route as RouteOption;
          const dest = action.destination as { lat: number; lon: number };
          const label = String(action.destination_label || route.summary);
          store.setSelectedDestination({ label, coord: dest });
          store.setTravelProfile((action.profile as RouteProfile) || store.travelProfile);
          store.setRoutes(route, []);
          await onConfirmStartNavigation();
        } else if (type === "stop_navigation") {
          await onStopNavigation();
        } else if (type === "open_street_view" && action.imagery) {
          const imagery = action.imagery as ImagerySearchResponse;
          store.setImageryState({
            response: imagery,
            selectedImage: imagery.images[0] ?? null,
          });
          store.setRightPanelTab("streetview");
        } else if (type === "request_location") {
          try {
            await onRequestLocation();
          } catch {
            // Permission denial or GPS error is already surfaced in GPS status
          }
        }
      }
    },
    [onConfirmStartNavigation, onRequestLocation, onStopNavigation]
  );

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || aiLoading) return;

      const priorMessages = useNavStore.getState().chatMessages.slice(-10).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const timeStr = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      setDestinationCandidates([]);
      addChatMessage({
        id: `u_${Date.now()}`,
        role: "user",
        content: trimmed,
        timestamp: timeStr,
      });
      setInput("");
      setAiLoading(true);

      try {
        let st = useNavStore.getState();
        const needsGps =
          /\b(nearest|near me|near my location|around me|nearby|current location|my location|from here)\b/i.test(
            trimmed
          );
        if (
          !st.currentFix &&
          needsGps &&
          st.gpsStatus !== "denied" &&
          st.gpsStatus !== "unsupported"
        ) {
          try {
            await onRequestLocation();
          } catch {
            // Let the AI know GPS was unavailable/denied via context
          }
          st = useNavStore.getState();
        }

        const effectiveOrigin =
          st.originMode === "my_location"
            ? st.currentFix
              ? { lat: st.currentFix.lat, lon: st.currentFix.lon }
              : null
            : st.selectedOrigin?.coord ?? null;
        const effectiveOriginLabel =
          st.originMode === "my_location"
            ? st.currentFix
              ? "My Current Location"
              : null
            : st.selectedOrigin?.label ?? null;

        const res = await sendAssistantChat({
          message: trimmed,
          history: priorMessages,
          context: {
            current_location: st.currentFix
              ? { lat: st.currentFix.lat, lon: st.currentFix.lon }
              : null,
            gps_accuracy_m: st.currentFix?.accuracy ?? null,
            origin_mode: st.originMode,
            active_origin_label: effectiveOriginLabel,
            active_origin: effectiveOrigin,
            visualization_mode: st.visualizationMode,
            active_session_id: st.navigationSessionId,
            navigation_status: st.navigationStatus,
            active_profile: st.travelProfile,
            active_destination_label: st.selectedDestination?.label ?? null,
            active_destination: st.selectedDestination?.coord ?? null,
            pending_destination_label: st.pendingConfirmation?.destination_label ?? null,
            pending_destination: st.pendingConfirmation?.destination ?? null,
            remaining_distance_m: st.remainingDistanceM,
            remaining_duration_s: st.remainingDurationS,
            language: st.language,
          },
        });

        await applyUiActions(res.ui_actions);

        const hasPreviewRoute = res.ui_actions.some(
          (a) => a.type === "preview_route" || a.type === "swap_origin_destination"
        );
        if (!hasPreviewRoute) {
          const searchResults = [...res.tool_calls]
            .reverse()
            .find(
              (tool) =>
                (tool.tool_name === "search_location" ||
                  tool.tool_name === "search_destination") &&
                tool.success
            )?.data.results;
          if (Array.isArray(searchResults) && searchResults.length > 0) {
            setDestinationCandidates(searchResults as GeocodingResult[]);
          }
        }

        if (res.requires_confirmation && res.pending_action) {
          setPendingConfirmation(res.pending_action as never);
        }

        const toolsUsed = res.tool_calls.map((t) => t.tool_name);
        addChatMessage({
          id: `a_${Date.now()}`,
          role: "assistant",
          content: res.reply,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          toolsUsed,
          toolResults: res.tool_calls.map((tool) => ({
            tool_name: tool.tool_name,
            success: tool.success,
            error: tool.error,
          })),
        });

        // Spoken AI response via Web Speech API
        if (!useNavStore.getState().voiceMuted && "speechSynthesis" in window) {
          const cleanSpeech = res.reply.replace(/[*#|`]/g, " ").slice(0, 260);
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(cleanSpeech);
          u.lang = res.language === "ta" ? "ta-IN" : "en-US";
          window.speechSynthesis.speak(u);
        }
      } catch (err) {
        addChatMessage({
          id: `err_${Date.now()}`,
          role: "assistant",
          content: `Error: ${err instanceof Error ? err.message : "Assistant request failed."}`,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        });
      } finally {
        setAiLoading(false);
      }
    },
    [
      addChatMessage,
      aiLoading,
      applyUiActions,
      onRequestLocation,
      setAiLoading,
      setPendingConfirmation,
    ]
  );

  const { speechSupported, isListening, startListening, stopListening } =
    useVoiceAssistant((transcript) => {
      void sendMessage(transcript);
    });

  return (
    <div className="flex h-full flex-col gap-2.5 p-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
          <Sparkles className="h-4 w-4 text-sky-400" />
          AI Navigation Assistant
        </h3>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-400">Groq Tool-Calling</span>
          <button
            type="button"
            onClick={() => {
              clearChat();
              setDestinationCandidates([]);
              setInput("");
            }}
            title="Clear conversation"
            aria-label="Clear conversation"
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <VoiceAssistant
        speechSupported={speechSupported}
        isListening={isListening}
        onStartListening={startListening}
        onStopListening={stopListening}
      />

      <MessageList messages={chatMessages} loading={aiLoading} />

      {destinationCandidates.length > 0 && (
        <div className="max-h-40 shrink-0 space-y-1 overflow-y-auto rounded-lg border border-sky-500/30 bg-slate-900/80 p-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-sky-300">
            Select matching destination
          </p>
          {destinationCandidates.slice(0, 5).map((item) => (
            <button
              key={item.place_id}
              type="button"
              onClick={() => {
                setDestinationCandidates([]);
                void onSelectDestination(item);
              }}
              className="block w-full rounded-md px-2 py-1.5 text-left hover:bg-slate-800"
            >
              <span className="block truncate text-xs font-medium text-slate-100">{item.name}</span>
              <span className="block truncate text-[10px] text-slate-400">
                {item.formatted_address}
              </span>
              <span className="block text-[10px] text-slate-500">
                {item.lat.toFixed(5)}, {item.lon.toFixed(5)}
              </span>
            </button>
          ))}
        </div>
      )}

      {pendingConfirmation && (
        <div className="rounded-xl border border-sky-500/50 bg-sky-500/10 p-2.5 text-xs space-y-2">
          <p className="font-semibold text-sky-200">
            Confirm Navigation to {pendingConfirmation.destination_label}?
          </p>
          <p className="text-[11px] text-slate-300">
            {formatDistance(pendingConfirmation.distance_m)} •{" "}
            {formatDuration(pendingConfirmation.duration_s)} ({pendingConfirmation.profile})
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              className="flex-1"
              onClick={async () => {
                useNavStore.getState().setSelectedDestination({
                  label: pendingConfirmation.destination_label,
                  coord: pendingConfirmation.destination,
                });
                setPendingConfirmation(null);
                await onConfirmStartNavigation();
              }}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Confirm & Start
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setPendingConfirmation(null)}
            >
              <XCircle className="h-3.5 w-3.5" />
              Cancel
            </Button>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-1">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp}
            type="button"
            onClick={() => void sendMessage(qp)}
            className="rounded-full border border-slate-700/80 bg-slate-900/70 px-2 py-0.5 text-[10px] text-slate-300 hover:border-sky-500/60 hover:text-sky-200"
          >
            {qp}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage(input);
        }}
        className="flex gap-1.5"
      >
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask in English or தமிழ்..."
          disabled={aiLoading}
        />
        <Button type="submit" size="icon" disabled={aiLoading || !input.trim()} aria-label="Send message">
          <Send className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
