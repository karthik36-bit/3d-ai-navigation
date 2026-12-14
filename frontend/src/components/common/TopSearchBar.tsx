import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, Navigation, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { searchLocations } from "@/services/geocodingService";
import { useNavStore } from "@/stores/useNavStore";
import type { GeocodingResult } from "@/types/navigation";

export function TopSearchBar({
  inputRef,
  onSelectDestination,
}: {
  inputRef: React.RefObject<HTMLInputElement>;
  onSelectDestination: (item: GeocodingResult) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const abortRef = useRef<AbortController | null>(null);

  const currentFix = useNavStore((s) => s.currentFix);
  const language = useNavStore((s) => s.language);
  const query = useNavStore((s) => s.searchQuery);
  const searchResults = useNavStore((s) => s.searchResults);
  const setSearchQuery = useNavStore((s) => s.setSearchQuery);
  const setSearchResults = useNavStore((s) => s.setSearchResults);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      abortRef.current?.abort();
      setLoading(false);
      setErrorMsg(null);
      setSearchResults([]);
      return;
    }

    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;
    setOpen(true);
    setActiveIndex(-1);
    setSearchResults([]);
    setErrorMsg(null);
    setLoading(true);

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
        if (!res.success || !res.configured) {
          setErrorMsg(res.message || "Geocoding is not configured.");
          setSearchResults([]);
        } else {
          setSearchResults(res.results);
        }
      } catch (err) {
        if (!controller.signal.aborted && (err as Error).name !== "AbortError") {
          setErrorMsg(err instanceof Error ? err.message : "Search failed.");
          setSearchResults([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [currentFix?.lat, currentFix?.lon, language, query, setSearchResults]);

  useEffect(() => {
    if (searchResults.length > 0) setOpen(true);
  }, [searchResults]);

  const selectResult = (item: GeocodingResult) => {
    setOpen(false);
    setActiveIndex(-1);
    abortRef.current?.abort();
    onSelectDestination(item);
  };

  return (
    <div className="relative z-30 w-full max-w-md">
      <div className="relative flex items-center">
        <Search className="pointer-events-none absolute left-3 h-4 w-4 text-slate-400" />
        <Input
          ref={inputRef}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setOpen(false);
              setActiveIndex(-1);
            } else if (event.key === "ArrowDown" && searchResults.length) {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((index) => (index + 1) % searchResults.length);
            } else if (event.key === "ArrowUp" && searchResults.length) {
              event.preventDefault();
              setOpen(true);
              setActiveIndex((index) => (index <= 0 ? searchResults.length - 1 : index - 1));
            } else if (
              event.key === "Enter" &&
              open &&
              activeIndex >= 0 &&
              searchResults[activeIndex]
            ) {
              event.preventDefault();
              selectResult(searchResults[activeIndex]);
            }
          }}
          placeholder="Search destination, address, or landmark..."
          role="combobox"
          aria-autocomplete="list"
          aria-label="Search destination, address, or landmark..."
          aria-expanded={open && query.trim().length > 0}
          aria-controls="destination-search-results"
          aria-activedescendant={activeIndex >= 0 ? `destination-option-${activeIndex}` : undefined}
          className="h-10 rounded-xl border-slate-700/90 bg-[#0f172a]/95 pl-9 pr-9 shadow-xl backdrop-blur"
        />
        {loading ? (
          <Loader2 className="absolute right-3 h-4 w-4 animate-spin text-sky-400" />
        ) : (
          query && (
            <button
              type="button"
              onClick={() => {
                abortRef.current?.abort();
                setSearchQuery("");
                setSearchResults([]);
                setErrorMsg(null);
                setLoading(false);
                setOpen(false);
                inputRef.current?.focus();
              }}
              className="absolute right-3 text-slate-400 hover:text-white"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )
        )}
      </div>

      {errorMsg && (
        <div className="mt-1.5 rounded-lg border border-amber-500/40 bg-slate-950/95 px-3 py-2 text-xs text-amber-200 shadow-lg">
          {errorMsg}
        </div>
      )}

      {open && query.trim().length > 0 && (
        <div
          id="destination-search-results"
          role="listbox"
          aria-label="Destination suggestions"
          className="mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-slate-700/80 bg-[#0f172a]/95 p-1.5 shadow-2xl backdrop-blur"
        >
          {loading && (
            <p role="status" className="flex items-center gap-2 px-2.5 py-3 text-xs text-slate-300">
              <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
              Searching destinations...
            </p>
          )}
          {!loading && errorMsg && (
            <p role="alert" className="px-2.5 py-3 text-xs text-amber-200">{errorMsg}</p>
          )}
          {!loading && !errorMsg && searchResults.length === 0 && (
            <p className="px-2.5 py-3 text-xs text-slate-400">
              {query.trim().length < 2
                ? "Enter at least 2 characters to search."
                : "No destinations found. Try a nearby city or a more specific name."}
            </p>
          )}
          {!loading &&
            searchResults.map((item, index) => (
              <div
                key={item.place_id}
                id={`destination-option-${index}`}
                role="option"
                aria-selected={activeIndex === index}
                className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 ${
                  activeIndex === index ? "bg-slate-800/90" : "hover:bg-slate-800/80"
                }`}
              >
                <button
                  type="button"
                  className="flex min-w-0 flex-1 items-start gap-2 text-left"
                  onClick={() => selectResult(item)}
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-medium text-slate-100">{item.name}</span>
                    <span className="block truncate text-[11px] text-slate-400">{item.formatted_address}</span>
                    <span className="block text-[10px] text-slate-500">
                      {item.lat.toFixed(5)}, {item.lon.toFixed(5)}
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => selectResult(item)}
                  aria-label={`Route to ${item.name}`}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-sky-500/20 px-2 py-1 text-[11px] font-medium text-sky-300 hover:bg-sky-500/30"
                >
                  <Navigation className="h-3 w-3" />
                  Route
                </button>
              </div>
            ))}
        </div>
      )}
    </div>
  );
}
