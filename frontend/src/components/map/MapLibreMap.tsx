import { useEffect, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { syncRouteLayers } from "@/components/map/RouteLayer";
import { mapProvider } from "@/services/mapProvider";
import { useNavStore } from "@/stores/useNavStore";

export function MapLibreMap({
  onMapClick,
}: {
  onMapClick?: (lat: number, lon: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const gpsMarkerRef = useRef<maplibregl.Marker | null>(null);
  const originMarkerRef = useRef<maplibregl.Marker | null>(null);
  const destMarkerRef = useRef<maplibregl.Marker | null>(null);
  const placeMarkersRef = useRef<maplibregl.Marker[]>([]);
  const activeStyleRef = useRef<string | null>(null);
  const styleReadyRef = useRef<boolean>(false);
  const onMapClickRef = useRef(onMapClick);
  onMapClickRef.current = onMapClick;
  const [mapNotice, setMapNotice] = useState<string | null>(null);

  const currentFix = useNavStore((s) => s.currentFix);
  const originMode = useNavStore((s) => s.originMode);
  const selectedOrigin = useNavStore((s) => s.selectedOrigin);
  const selectedDestination = useNavStore((s) => s.selectedDestination);
  const primaryRoute = useNavStore((s) => s.primaryRoute);
  const alternativeRoutes = useNavStore((s) => s.alternativeRoutes);
  const nearbyPlaces = useNavStore((s) => s.nearbyPlaces);
  const flyToTarget = useNavStore((s) => s.flyToTarget);
  const mapStyle = useNavStore((s) => s.mapStyle);
  const mapConfig = useNavStore((s) => s.mapConfig);
  const mapPickTarget = useNavStore((s) => s.mapPickTarget);
  const setSelectedDestination = useNavStore((s) => s.setSelectedDestination);
  const setFollowUser = useNavStore((s) => s.setFollowUser);

  useEffect(() => {
    if (!containerRef.current) return;

    const initialCenter: [number, number] = mapConfig
      ? [mapConfig.default_center.lon, mapConfig.default_center.lat]
      : [80.2707, 13.0827];

    const styleUrl = mapProvider.styles[mapStyle] ?? mapProvider.styles.default;
    activeStyleRef.current = styleUrl;
    styleReadyRef.current = false;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: styleUrl,
      center: initialCenter,
      zoom: mapConfig?.default_zoom ?? 12,
      attributionControl: false,
      dragPan: true,
      scrollZoom: true,
      dragRotate: true,
      pitchWithRotate: true,
      touchZoomRotate: true,
      touchPitch: true,
    });

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: mapProvider.attribution,
      }),
      "bottom-left"
    );

    map.on("error", () => {
      setMapNotice("Map resources failed to load. Check your connection or retry.");
    });

    map.on("style.load", () => {
      styleReadyRef.current = true;
      setMapNotice(null);
      const state = useNavStore.getState();
      syncRouteLayers(map, state.primaryRoute, state.alternativeRoutes);
    });

    // Stop-following mode automatically when the user pans the map manually
    map.on("dragstart", () => {
      if (useNavStore.getState().followUser) {
        setFollowUser(false);
      }
    });

    map.on("click", (ev) => {
      const { lng, lat } = ev.lngLat;
      onMapClickRef.current?.(lat, lng);
    });

    mapRef.current = map;

    return () => {
      placeMarkersRef.current.forEach((m) => m.remove());
      gpsMarkerRef.current?.remove();
      originMarkerRef.current?.remove();
      destMarkerRef.current?.remove();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const styleUrl = mapProvider.styles[mapStyle] ?? mapProvider.styles.default;
    if (!map || activeStyleRef.current === styleUrl) return;
    activeStyleRef.current = styleUrl;
    styleReadyRef.current = false;
    map.setStyle(styleUrl);
  }, [mapStyle]);

  const retryMapLoad = () => {
    const map = mapRef.current;
    if (!map || !activeStyleRef.current) return;
    setMapNotice(null);
    styleReadyRef.current = false;
    map.setStyle(activeStyleRef.current);
  };

  // Fly-to camera updates
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyToTarget) return;
    map.flyTo({
      center: [flyToTarget.lon, flyToTarget.lat],
      zoom: flyToTarget.zoom ?? Math.max(map.getZoom(), 14),
      essential: true,
      duration: 900,
    });
  }, [flyToTarget]);

  // Blue marker: Current GPS position
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !currentFix) return;
    if (!gpsMarkerRef.current) {
      const el = document.createElement("div");
      el.title = "Current GPS Position";
      el.className =
        "h-4 w-4 rounded-full border-2 border-white bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.95)]";
      gpsMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([currentFix.lon, currentFix.lat])
        .setPopup(
          new maplibregl.Popup({ offset: 14 }).setText(
            `Current GPS (±${Math.round(currentFix.accuracy)} m)`
          )
        )
        .addTo(map);
    } else {
      gpsMarkerRef.current.setLngLat([currentFix.lon, currentFix.lat]);
    }
  }, [currentFix]);

  // Green marker: Starting position (Origin)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const effectiveOrigin =
      originMode === "my_location"
        ? currentFix
          ? { label: "My Current Location", coord: { lat: currentFix.lat, lon: currentFix.lon } }
          : null
        : selectedOrigin;

    if (!effectiveOrigin) {
      originMarkerRef.current?.remove();
      originMarkerRef.current = null;
      return;
    }

    if (!originMarkerRef.current) {
      originMarkerRef.current = new maplibregl.Marker({ color: "#10b981" })
        .setLngLat([effectiveOrigin.coord.lon, effectiveOrigin.coord.lat])
        .setPopup(new maplibregl.Popup({ offset: 18 }).setText(`Start: ${effectiveOrigin.label}`))
        .addTo(map);
    } else {
      originMarkerRef.current.setLngLat([effectiveOrigin.coord.lon, effectiveOrigin.coord.lat]);
      originMarkerRef.current.setPopup(
        new maplibregl.Popup({ offset: 18 }).setText(`Start: ${effectiveOrigin.label}`)
      );
    }
  }, [currentFix, originMode, selectedOrigin]);

  // Red marker: Destination
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (!selectedDestination) {
      destMarkerRef.current?.remove();
      destMarkerRef.current = null;
      return;
    }
    if (!destMarkerRef.current) {
      destMarkerRef.current = new maplibregl.Marker({ color: "#f43f5e" })
        .setLngLat([selectedDestination.coord.lon, selectedDestination.coord.lat])
        .setPopup(
          new maplibregl.Popup({ offset: 18 }).setText(`Destination: ${selectedDestination.label}`)
        )
        .addTo(map);
    } else {
      destMarkerRef.current.setLngLat([
        selectedDestination.coord.lon,
        selectedDestination.coord.lat,
      ]);
      destMarkerRef.current.setPopup(
        new maplibregl.Popup({ offset: 18 }).setText(`Destination: ${selectedDestination.label}`)
      );
    }
  }, [selectedDestination]);

  // Route polyline sync + fitBounds on new primary route
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (map.isStyleLoaded() || styleReadyRef.current) {
      syncRouteLayers(map, primaryRoute, alternativeRoutes);
    }
    if (primaryRoute?.geometry?.coordinates?.length) {
      const coords = primaryRoute.geometry.coordinates;
      const bounds = coords.reduce(
        (b, c) => b.extend(c as [number, number]),
        new maplibregl.LngLatBounds(coords[0], coords[0])
      );
      map.fitBounds(bounds, { padding: 75, maxZoom: 15, duration: 800 });
    }
  }, [primaryRoute, alternativeRoutes]);

  // Nearby place markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    placeMarkersRef.current.forEach((m) => m.remove());
    placeMarkersRef.current = [];

    nearbyPlaces.forEach((place) => {
      const el = document.createElement("button");
      el.type = "button";
      el.title = place.name;
      el.className =
        "h-3.5 w-3.5 rounded-full border border-white bg-amber-400 shadow hover:scale-125 transition-transform cursor-pointer";
      el.onclick = (e) => {
        e.stopPropagation();
        setSelectedDestination({
          label: place.name,
          coord: { lat: place.lat, lon: place.lon },
        });
      };
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat([place.lon, place.lat])
        .setPopup(
          new maplibregl.Popup({ offset: 12 }).setText(
            `${place.name}${place.address ? ` — ${place.address}` : ""}`
          )
        )
        .addTo(map);
      placeMarkersRef.current.push(marker);
    });
  }, [nearbyPlaces, setSelectedDestination]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className={`h-full w-full ${mapPickTarget ? "cursor-crosshair" : ""}`}
      />
      {mapPickTarget === "origin" && (
        <div className="pointer-events-none absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-full border border-emerald-500/50 bg-slate-950/90 px-3 py-1 text-xs font-medium text-emerald-300 shadow-lg">
          Click anywhere on the map to set Starting Position
        </div>
      )}
      {mapNotice && (
        <div
          role="alert"
          className="absolute left-4 bottom-20 z-10 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-slate-950/90 px-3 py-1.5 text-[11px] text-amber-200"
        >
          {mapNotice}
          <button
            type="button"
            onClick={retryMapLoad}
            className="pointer-events-auto font-semibold underline underline-offset-2 hover:text-amber-100"
          >
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
