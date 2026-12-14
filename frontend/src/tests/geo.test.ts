import { describe, expect, it } from "vitest";
import {
  distanceToLineStringM,
  haversineDistanceM,
  isValidGpsFix,
} from "@/utils/geo";

describe("Geospatial utilities", () => {
  it("computes realistic haversine distances", () => {
    const d = haversineDistanceM(13.0827, 80.2707, 13.0827, 80.2807);
    expect(d).toBeGreaterThan(1000);
    expect(d).toBeLessThan(1200);
  });

  it("filters implausible GPS jumps", () => {
    const base = {
      lat: 13.0827,
      lon: 80.2707,
      accuracy: 10,
      speed: 8,
      heading: 90,
      timestamp: 10_000,
    };
    const valid = { ...base, lat: 13.0828, timestamp: 12_000 };
    const impossible = { ...base, lat: 28.6139, lon: 77.209, timestamp: 12_000 };

    expect(isValidGpsFix(null, base)).toBe(true);
    expect(isValidGpsFix(base, valid)).toBe(true);
    expect(isValidGpsFix(base, impossible)).toBe(false);
  });

  it("measures distance to a route polyline", () => {
    const line: [number, number][] = [
      [80.27, 13.08],
      [80.28, 13.08],
    ];
    expect(distanceToLineStringM(13.08, 80.275, line)).toBeLessThan(2);
    expect(distanceToLineStringM(13.082, 80.275, line)).toBeGreaterThan(200);
  });
});
