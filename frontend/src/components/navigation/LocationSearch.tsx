import { useEffect, useId, useRef, useState } from "react";
import { Loader2, MapPin, Navigation, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { searchLocations } from "@/services/geocodingService";
import { useNavStore } from "@/stores/useNavStore";
import type { GeocodingResult } from "@/types/navigation";
import { cn } from "@/utils/format";

export interface LocationSearchProps {
  value: string;
  onValueChange: (val: string) => void;
  onSelect: (item: GeocodingResult) => void;
  onClear?: () => void;
  placeholder: string;
  ariaLabel: string;
  inputRef?: React.RefObject<HTMLInputElement>;
  leadingIcon?: React.ReactNode;
  accentColor?: "emerald" | "rose" | "sky";
  actionLabel?: string;
  className?: string;
  inputClassName?: string;
}

export function LocationSearch({
  value,
  onValueChange,
  onSelect,
  onClear,
  placeholder,
  ariaLabel,
  inputRef,
  leadingIcon,
  accentColor = "sky",
  actionLabel = "Select",
  className,
  inputClassName,
}: LocationSearchProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [results, setResults] = useState<GeocodingResult[]>([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [hasSearched, setHasSearched] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const suppressNextSearchRef = useRef(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const currentFix = useNavStore((s) => s.currentFix);
  const language = useNavStore((s) => s.language);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (suppressNextSearchRef.current) {
      suppressNextSearchRef.current = false;
      return;
    }

    const trimmed = value.trim();
    if (trimmed.length < 2) {
      abortRef.current?.abort();
      setLoading(false);
      setErrorMsg(null);
      setResults([]);
      setHasSearched(false);
      return;
    }

    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;
    setOpen(true);
    setActiveIndex(-1);
    setErrorMsg(null);
    setLoading(true);
    setHasSearched(false);

    const timer = window.setTimeout(async () => {
      try {
        const res = await searchLocations(
          trimmed,
          currentFix?.lat,
          currentFix?.lon,
          language,
          controller.signal
        );
        if (controller.signal.aborted) return;
        setHasSearched(true);
        if (!res.success || !res.configured) {
          setErrorMsg(res.message || "Geocoding service is unavailable.");
          setResults([]);
        } else {
          setResults(res.results);
        }
      } catch (err) {
        if (!controller.signal.aborted && (err as Error).name !== "AbortError") {
          setHasSearched(true);
          setErrorMsg(err instanceof Error ? err.message : "Location search failed.");
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [currentFix?.lat, currentFix?.lon, language, value]);

  const selectItem = (item: GeocodingResult) => {
    suppressNextSearchRef.current = true;
    setOpen(false);
    setActiveIndex(-1);
    setErrorMsg(null);
    setResults([]);
    abortRef.current?.abort();
    onSelect(item);
  };

  const handleClear = () => {
    abortRef.current?.abort();
    setResults([]);
    setErrorMsg(null);
    setLoading(false);
    setHasSearched(false);
    setOpen(false);
    setActiveIndex(-1);
    onValueChange("");
    onClear?.();
    inputRef?.current?.focus();
  };

  const pinClass =
    accentColor === "emerald"
      ? "text-emerald-400"
      : accentColor === "rose"
      ? "text-rose-400"
      : "text-sky-400";

  return (
    <div ref={containerRef} className={cn("relative w-full", className)}>
      <div className="relative flex items-center">
        <span className="pointer-events-none absolute left-3 flex items-center">
          {leadingIcon ?? <Search className="h-3.5 w-3.5 text-slate-400" />}
        </span>
        <Input
          ref={inputRef}
          value={value}
          onFocus={() => {
            if (value.trim().length > 0 && (results.length > 0 || loading || errorMsg || hasSearched)) {
              setOpen(true);
            }
          }}
          onChange={(e) => {
            suppressNextSearchRef.current = false;
            onValueChange(e.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setOpen(false);
              setActiveIndex(-1);
            } else if (event.key === "ArrowDown" && results.length > 0) {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((idx) => (idx + 1) % results.length);
            } else if (event.key === "ArrowUp" && results.length > 0) {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((idx) => (idx <= 0 ? results.length - 1 : idx - 1));
            } else if (event.key === "Enter" && open && results.length > 0) {
              event.preventDefault();
              const chosen = activeIndex >= 0 ? results[activeIndex] : results[0];
              if (chosen) selectItem(chosen);
            }
          }}
          placeholder={placeholder}
          role="combobox"
          aria-autocomplete="list"
          aria-label={ariaLabel}
          aria-expanded={open && value.trim().length > 0}
          aria-controls={listboxId}
          aria-activedescendant={
            activeIndex >= 0 ? `${listboxId}-option-${activeIndex}` : undefined
          }
          className={cn(
            "h-9 rounded-lg border-slate-700/90 bg-slate-900/95 pl-9 pr-8 text-xs",
            inputClassName
          )}
        />
        {loading ? (
          <Loader2 className="absolute right-2.5 h-3.5 w-3.5 animate-spin text-sky-400" />
        ) : (
          value && (
            <button
              type="button"
              onClick={handleClear}
              className="absolute right-2.5 text-slate-400 hover:text-white"
              aria-label={`Clear ${ariaLabel}`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )
        )}
      </div>

      {open && value.trim().length > 0 && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={`${ariaLabel} suggestions`}
          className="absolute left-0 right-0 z-50 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-700/90 bg-[#0f172a]/98 p-1.5 shadow-2xl backdrop-blur"
        >
          {value.trim().length < 2 && (
            <p className="px-2.5 py-2 text-[11px] text-slate-400">
              Enter at least 2 characters to search.
            </p>
          )}
          {value.trim().length >= 2 && loading && (
            <p role="status" className="flex items-center gap-2 px-2.5 py-2.5 text-xs text-slate-300">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" />
              Searching locations...
            </p>
          )}
          {!loading && errorMsg && (
            <p role="alert" className="px-2.5 py-2 text-xs text-amber-200">
              {errorMsg}
            </p>
          )}
          {!loading && !errorMsg && hasSearched && results.length === 0 && (
            <p className="px-2.5 py-2 text-xs text-slate-400">
              No matching locations found. Try a city, street, or landmark name.
            </p>
          )}
          {!loading &&
            results.map((item, index) => (
              <div
                key={item.place_id}
                id={`${listboxId}-option-${index}`}
                role="option"
                aria-selected={activeIndex === index}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-lg px-2 py-1.5",
                  activeIndex === index ? "bg-slate-800" : "hover:bg-slate-800/75"
                )}
              >
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-start gap-2 text-left"
                  onClick={() => selectItem(item)}
                >
                  <MapPin className={cn("mt-0.5 h-3.5 w-3.5 shrink-0", pinClass)} />
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium text-slate-100">
                      {item.name}
                    </span>
                    <span className="block truncate text-[11px] text-slate-400">
                      {item.formatted_address}
                    </span>
                    <span className="block text-[10px] text-slate-500">
                      {item.lat.toFixed(5)}, {item.lon.toFixed(5)}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => selectItem(item)}
                  aria-label={`${actionLabel} ${item.name}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-sky-500/20 px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-500/30"
                >
                  <Navigation className="h-3 w-3" />
                  {actionLabel}
                </button>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
