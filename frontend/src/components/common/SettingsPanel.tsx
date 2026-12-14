import { ShieldCheck, Sliders, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { useNavStore } from "@/stores/useNavStore";

export function SettingsPanel({ onClose }: { onClose: () => void }) {
  const consentSaveHistory = useNavStore((s) => s.consentSaveHistory);
  const setConsentSaveHistory = useNavStore((s) => s.setConsentSaveHistory);
  const language = useNavStore((s) => s.language);
  const setLanguage = useNavStore((s) => s.setLanguage);
  const voiceMuted = useNavStore((s) => s.voiceMuted);
  const setVoiceMuted = useNavStore((s) => s.setVoiceMuted);
  const mapConfig = useNavStore((s) => s.mapConfig);

  const services = mapConfig?.services || {};

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <Card className="w-full max-w-md p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-100 flex items-center gap-2">
            <Sliders className="h-4 w-4 text-sky-400" />
            Navigation & Privacy Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <label className="flex items-start justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3 cursor-pointer">
            <div>
              <p className="font-medium text-slate-100 flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                Save GPS Breadcrumb History
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Off by default. GPS coordinates are only persisted to the database during navigation when you opt in.
              </p>
            </div>
            <input
              type="checkbox"
              checked={consentSaveHistory}
              onChange={(e) => setConsentSaveHistory(e.target.checked)}
              className="mt-1 h-4 w-4 accent-sky-500"
            />
          </label>

          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-3">
            <div>
              <p className="font-medium text-slate-100">Assistant & Voice Language</p>
              <p className="text-[11px] text-slate-400">Supports English and Tamil (தமிழ்)</p>
            </div>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as "en" | "ta")}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-100"
            >
              <option value="en">English</option>
              <option value="ta">தமிழ் (Tamil)</option>
            </select>
          </div>

          <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-3 cursor-pointer">
            <div>
              <p className="font-medium text-slate-100">Mute Spoken Announcements</p>
              <p className="text-[11px] text-slate-400">Silence Web Speech TTS responses</p>
            </div>
            <input
              type="checkbox"
              checked={voiceMuted}
              onChange={(e) => setVoiceMuted(e.target.checked)}
              className="h-4 w-4 accent-sky-500"
            />
          </label>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 space-y-2">
            <p className="font-medium text-slate-200">Connected Geospatial Providers</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(services).map(([name, ok]) => (
                <Badge key={name} variant={ok ? "success" : "warning"}>
                  {name}: {ok ? "ready" : "not configured"}
                </Badge>
              ))}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
