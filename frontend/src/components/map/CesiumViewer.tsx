import { useEffect, useRef, useState } from "react";
import * as Cesium from "cesium";
import { BuildingLayer } from "@/components/map/BuildingLayer";
import { useNavStore } from "@/stores/useNavStore";

const CESIUM_ION_TOKEN = (import.meta.env.VITE_CESIUM_ION_TOKEN || "").trim();

export function CesiumViewer({
  mode,
  onRouteTo,
  onInspectImagery,
}: {
  mode: "3d_globe" | "3d_city";
  onRouteTo: (lat: number, lon: number, label: string) => void;
  onInspectImagery: (lat: number, lon: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<Cesium.Viewer | null>(null);
  const routeEntityRef = useRef<Cesium.Entity | null>(null);
  const gpsEntityRef = useRef<Cesium.Entity | null>(null);
  const originEntityRef = useRef<Cesium.Entity | null>(null);
  const destEntityRef = useRef<Cesium.Entity | null>(null);
  const [cesiumNotice, setCesiumNotice] = useState<string | null>(null);

  const currentFix = useNavStore((s) => s.currentFix);
  const originMode = useNavStore((s) => s.originMode);
  const selectedOrigin = useNavStore((s) => s.selectedOrigin);
  const selectedDestination = useNavStore((s) => s.selectedDestination);
  const primaryRoute = useNavStore((s) => s.primaryRoute);
  const flyToTarget = useNavStore((s) => s.flyToTarget);
  const mapConfig = useNavStore((s) => s.mapConfig);
  const setSelectedBuilding = useNavStore((s) => s.setSelectedBuilding);

  useEffect(() => {
    if (!containerRef.current) return;
    let disposed = false;

    if (CESIUM_ION_TOKEN) {
      Cesium.Ion.defaultAccessToken = CESIUM_ION_TOKEN;
    } else {
      setCesiumNotice(
        "VITE_CESIUM_ION_TOKEN is missing — rendering 3D ellipsoid with OpenStreetMap imagery without terrain or OSM 3D Buildings."
      );
    }

    const viewer = new Cesium.Viewer(containerRef.current, {
      animation: false,
      timeline: false,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: true,
      baseLayer: new Cesium.ImageryLayer(
        new Cesium.OpenStreetMapImageryProvider({
          url: "https://tile.openstreetmap.org/",
        })
      ),
    });

    viewer.scene.globe.enableLighting = false;
    viewer.scene.globe.depthTestAgainstTerrain = true;
    viewerRef.current = viewer;

    // Load Cesium ion World Terrain and OSM Buildings when token is configured
    if (CESIUM_ION_TOKEN) {
      (async () => {
        try {
          const terrain = await Cesium.createWorldTerrainAsync();
          if (!disposed) {
            viewer.terrainProvider = terrain;
          }
        } catch {
          if (!disposed) {
            setCesiumNotice(
              "Cesium ion terrain unavailable — falling back to ellipsoid surface."
            );
          }
        }

        try {
          const buildingsTileset = await Cesium.createOsmBuildingsAsync();
          if (!disposed) {
            viewer.scene.primitives.add(buildingsTileset);
          }
        } catch {
          if (!disposed) {
            setCesiumNotice(
              "Cesium OSM Buildings unavailable for the current token/network."
            );
          }
        }
      })();
    }

    // Building & coordinate click inspection
    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
    handler.setInputAction((movement: Cesium.ScreenSpaceEventHandler.PositionedEvent) => {
      const picked = viewer.scene.pick(movement.position);
      const cartesian = viewer.scene.pickPosition(movement.position);
      let lat: number | undefined;
      let lon: number | undefined;
      if (cartesian) {
        const carto = Cesium.Cartographic.fromCartesian(cartesian);
        lat = Cesium.Math.toDegrees(carto.latitude);
        lon = Cesium.Math.toDegrees(carto.longitude);
      }

      if (picked instanceof Cesium.Cesium3DTileFeature) {
        const propIds = picked.getPropertyIds();
        const props: Record<string, string | number | boolean> = {};
        for (const id of propIds) {
          const val = picked.getProperty(id);
          if (val !== undefined && val !== null && val !== "") {
            props[id] = val;
          }
        }
        const bName =
          String(props["name"] || props["building"] || "OSM 3D Building");
        setSelectedBuilding({ name: bName, properties: props, lat, lon });
      } else {
        setSelectedBuilding(null);
      }
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    const center = useNavStore.getState().currentFix ?? mapConfig?.default_center ?? {
      lat: 13.0827,
      lon: 80.2707,
    };

    viewer.camera.setView({
      destination: Cesium.Cartesian3.fromDegrees(
        center.lon,
        center.lat,
        mode === "3d_globe" ? 1_800_000 : 1_100
      ),
      orientation: {
        heading: 0,
        pitch: Cesium.Math.toRadians(mode === "3d_globe" ? -85 : -42),
        roll: 0,
      },
    });

    return () => {
      disposed = true;
      handler.destroy();
      setSelectedBuilding(null);
      if (!viewer.isDestroyed()) {
        viewer.destroy();
      }
      viewerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch between 3D Globe & 3D City camera angles
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;

    const target =
      flyToTarget ??
      currentFix ??
      selectedDestination?.coord ??
      mapConfig?.default_center ?? { lat: 13.0827, lon: 80.2707 };

    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        target.lon,
        target.lat,
        mode === "3d_globe" ? 1_800_000 : 850
      ),
      orientation: {
        heading: Cesium.Math.toRadians(0),
        pitch: Cesium.Math.toRadians(mode === "3d_globe" ? -86 : -40),
        roll: 0,
      },
      duration: 1.2,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // Fly to target updates
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed() || !flyToTarget) return;
    viewer.camera.flyTo({
      destination: Cesium.Cartesian3.fromDegrees(
        flyToTarget.lon,
        flyToTarget.lat,
        mode === "3d_globe" ? 1_200_000 : 750
      ),
      orientation: {
        heading: 0,
        pitch: Cesium.Math.toRadians(mode === "3d_globe" ? -82 : -42),
        roll: 0,
      },
      duration: 1.0,
    });
  }, [flyToTarget, mode]);

  // Live GPS marker in 3D
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    if (gpsEntityRef.current) {
      viewer.entities.remove(gpsEntityRef.current);
      gpsEntityRef.current = null;
    }
    if (!currentFix) return;
    gpsEntityRef.current = viewer.entities.add({
      position: Cesium.Cartesian3.fromDegrees(currentFix.lon, currentFix.lat, 12),
      point: {
        pixelSize: 12,
        color: Cesium.Color.DEEPSKYBLUE,
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: 2,
        heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND,
      },
      label: {
        text: "You",
        font: "12px sans-serif",
        pixelOffset: new Cesium.Cartesian2(0, -18),
        fillColor: Cesium.Color.WHITE,
        showBackground: true,
      },
    });
  }, [currentFix]);

  // Green origin pin in 3D
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    if (originEntityRef.current) {
      viewer.entities.remove(originEntityRef.current);
      originEntityRef.current = null;
    }
    const effectiveOrigin =
      originMode === "my_location"
        ? currentFix
          ? { label: "My Current Location", coord: { lat: currentFix.lat, lon: currentFix.lon } }
          : null
        : selectedOrigin;
    if (!effectiveOrigin) return;
    originEntityRef.current = viewer.entities.add({
      position: Cesium.Cartesian3.fromDegrees(
        effectiveOrigin.coord.lon,
        effectiveOrigin.coord.lat,
        18
      ),
      point: {
        pixelSize: 13,
        color: Cesium.Color.fromCssColorString("#10b981"),
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: 2,
        heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND,
      },
      label: {
        text: `Start: ${effectiveOrigin.label}`,
        font: "12px sans-serif",
        pixelOffset: new Cesium.Cartesian2(0, -22),
        fillColor: Cesium.Color.WHITE,
        showBackground: true,
      },
    });
  }, [currentFix, originMode, selectedOrigin]);

  // Destination pin in 3D
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    if (destEntityRef.current) {
      viewer.entities.remove(destEntityRef.current);
      destEntityRef.current = null;
    }
    if (!selectedDestination) return;
    destEntityRef.current = viewer.entities.add({
      position: Cesium.Cartesian3.fromDegrees(
        selectedDestination.coord.lon,
        selectedDestination.coord.lat,
        20
      ),
      point: {
        pixelSize: 14,
        color: Cesium.Color.CRIMSON,
        outlineColor: Cesium.Color.WHITE,
        outlineWidth: 2,
        heightReference: Cesium.HeightReference.RELATIVE_TO_GROUND,
      },
      label: {
        text: selectedDestination.label,
        font: "12px sans-serif",
        pixelOffset: new Cesium.Cartesian2(0, -22),
        fillColor: Cesium.Color.WHITE,
        showBackground: true,
      },
    });
  }, [selectedDestination]);

  // Route polyline in 3D
  useEffect(() => {
    const viewer = viewerRef.current;
    if (!viewer || viewer.isDestroyed()) return;
    if (routeEntityRef.current) {
      viewer.entities.remove(routeEntityRef.current);
      routeEntityRef.current = null;
    }
    if (!primaryRoute?.geometry?.coordinates?.length) return;
    const flatDegrees: number[] = [];
    for (const [lon, lat] of primaryRoute.geometry.coordinates) {
      flatDegrees.push(lon, lat);
    }
    routeEntityRef.current = viewer.entities.add({
      polyline: {
        positions: Cesium.Cartesian3.fromDegreesArray(flatDegrees),
        width: 6,
        material: Cesium.Color.CYAN,
        clampToGround: true,
      },
    });
  }, [primaryRoute]);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      {cesiumNotice && (
        <div className="pointer-events-none absolute left-4 bottom-20 z-10 max-w-md rounded-lg border border-amber-500/40 bg-slate-950/90 px-3 py-1.5 text-[11px] text-amber-200">
          {cesiumNotice}
        </div>
      )}
      <BuildingLayer onRouteTo={onRouteTo} onInspectImagery={onInspectImagery} />
    </div>
  );
}
