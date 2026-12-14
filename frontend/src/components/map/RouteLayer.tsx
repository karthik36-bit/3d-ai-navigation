import type maplibregl from "maplibre-gl";
import type { RouteOption } from "@/types/navigation";

export const PRIMARY_ROUTE_SOURCE = "primary-route-source";
export const PRIMARY_ROUTE_LAYER = "primary-route-layer";
export const ALT_ROUTES_SOURCE = "alt-routes-source";
export const ALT_ROUTES_LAYER = "alt-routes-layer";

export function syncRouteLayers(
  map: maplibregl.Map,
  primaryRoute: RouteOption | null,
  alternativeRoutes: RouteOption[]
) {
  if (!map.isStyleLoaded()) return;

  const altFeatures = alternativeRoutes.map((route) => ({
    type: "Feature" as const,
    properties: { route_id: route.route_id },
    geometry: route.geometry,
  }));

  const altData: GeoJSON.FeatureCollection = {
    type: "FeatureCollection",
    features: altFeatures,
  };

  const primaryData: GeoJSON.FeatureCollection = primaryRoute
    ? {
        type: "FeatureCollection",
        features: [
          {
            type: "Feature",
            properties: { route_id: primaryRoute.route_id },
            geometry: primaryRoute.geometry,
          },
        ],
      }
    : { type: "FeatureCollection", features: [] };

  const altSrc = map.getSource(ALT_ROUTES_SOURCE) as maplibregl.GeoJSONSource | undefined;
  if (altSrc) {
    altSrc.setData(altData);
  } else {
    map.addSource(ALT_ROUTES_SOURCE, { type: "geojson", data: altData });
    map.addLayer({
      id: ALT_ROUTES_LAYER,
      type: "line",
      source: ALT_ROUTES_SOURCE,
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": "#64748b",
        "line-width": 4,
        "line-opacity": 0.65,
        "line-dasharray": [2, 1.5],
      },
    });
  }

  const primarySrc = map.getSource(PRIMARY_ROUTE_SOURCE) as
    | maplibregl.GeoJSONSource
    | undefined;
  if (primarySrc) {
    primarySrc.setData(primaryData);
  } else {
    map.addSource(PRIMARY_ROUTE_SOURCE, { type: "geojson", data: primaryData });
    map.addLayer({
      id: PRIMARY_ROUTE_LAYER,
      type: "line",
      source: PRIMARY_ROUTE_SOURCE,
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": "#38bdf8",
        "line-width": 6,
        "line-opacity": 0.92,
      },
    });
  }
}
