import { Languages, Mic, MicOff, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNavStore } from "@/stores/useNavStore";
import { cn } from "@/utils/format";

export function VoiceAssistant({
  speechSupported,
  isListening,
  onStartListening,
  onStopListening,
}: {
  speechSupported: boolean;
  isListening: boolean;
  onStartListening: () => void;
  onStopListening: () => void;
}) {
  const language = useNavStore((s) => s.language);
  const setLanguage = useNavStore((s) => s.setLanguage);
  const voiceMuted = useNavStore((s) => s.voiceMuted);
  const setVoiceMuted = useNavStore((s) => s.setVoiceMuted);

  return (
    <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-2.5 py-1.5">
      <div className="flex items-center gap-1.5">
        <Button
          size="sm"
          variant={isListening ? "destructive" : "secondary"}
          disabled={!speechSupported}
          onClick={isListening ? onStopListening : onStartListening}
          title={
            speechSupported
              ? "Voice command (English / Tamil)"
              : "Web Speech Recognition unsupported in this browser"
          }
        >
          {isListening ? (
            <MicOff className="h-3.5 w-3.5 animate-pulse" />
          ) : (
            <Mic className="h-3.5 w-3.5 text-sky-400" />
          )}
          <span className="text-[11px]">
            {!speechSupported ? "No Mic API" : isListening ? "Listening..." : "Voice"}
          </span>
        </Button>

        <Button
          size="icon"
          variant="ghost"
          className="h-8 w-8"
          onClick={() => setVoiceMuted(!voiceMuted)}
          title={voiceMuted ? "Unmute voice instructions" : "Mute voice instructions"}
        >
          {voiceMuted ? (
            <VolumeX className="h-4 w-4 text-rose-400" />
          ) : (
            <Volume2 className="h-4 w-4 text-emerald-400" />
          )}
        </Button>
      </div>

      <button
        type="button"
        onClick={() => setLanguage(language === "en" ? "ta" : "en")}
        className={cn(
          "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
          language === "ta"
            ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
            : "border-slate-700 bg-slate-800 text-slate-200 hover:border-slate-600"
        )}
        title="Switch assistant and voice language between English and Tamil"
      >
        <Languages className="h-3.5 w-3.5" />
        {language === "ta" ? "தமிழ்" : "EN"}
      </button>
    </div>
  );
}
