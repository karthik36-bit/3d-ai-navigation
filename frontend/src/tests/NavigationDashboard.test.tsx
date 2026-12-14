import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { useNavStore } from "@/stores/useNavStore";

function installGeolocationMock(mode: "active" | "denied" = "active") {
  const watchPosition = vi.fn(
    (success: PositionCallback, error?: PositionErrorCallback | null) => {
      if (mode === "active") {
        success({
          coords: {
            latitude: 13.0604,
            longitude: 80.2496,
            accuracy: 14,
            altitude: null,
            altitudeAccuracy: null,
            heading: 90,
            speed: 0,
          },
          timestamp: Date.now(),
        } as GeolocationPosition);
      } else if (error) {
        error({
          code: 1,
          message: "User denied Geolocation",
          PERMISSION_DENIED: 1,
          POSITION_UNAVAILABLE: 2,
          TIMEOUT: 3,
        } as GeolocationPositionError);
      }
      return 42;
    }
  );
  const clearWatch = vi.fn();
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      watchPosition,
      clearWatch,
      getCurrentPosition: vi.fn(),
    },
  });
  return { watchPosition, clearWatch };
}

describe("NavigationDashboard", () => {
  beforeEach(() => {
    useNavStore.setState({
      visualizationMode: "2d",
      rightPanelOpen: true,
      rightPanelTab: "assistant",
      sidebarSection: "explore",
      originMode: "my_location",
      mapPickTarget: null,
      selectedOrigin: null,
      selectedDestination: null,
      currentFix: null,
      gpsStatus: "idle",
      gpsError: null,
      primaryRoute: null,
      alternativeRoutes: [],
      navigationError: null,
      navigationStatus: "idle",
    });
    installGeolocationMock("active");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/api/config/map")) {
          return {
            ok: true,
            json: async () => ({
              default_center: { lat: 13.0827, lon: 80.2707 },
              default_zoom: 12,
              routing_provider: "OSRM",
              supported_profiles: ["driving", "walking", "cycling"],
              traffic_data_available: false,
              traffic_notice: "No live traffic",
              attribution: {},
              services: {
                openfreemap: true,
                cesium: true,
                geoapify: true,
                mapillary: false,
                groq: true,
              },
            }),
          };
        }
        if (url.includes("/api/geocoding/search")) {
          const parsed = new URL(url, "http://localhost");
          const q = (parsed.searchParams.get("q") || "").toLowerCase();
          if (q.includes("invalidxyz")) {
            return {
              ok: true,
              json: async () => ({
                query: q,
                success: true,
                configured: true,
                results: [],
                message: "No matching locations found.",
              }),
            };
          }
          if (q.includes("keyfail")) {
            return {
              ok: true,
              json: async () => ({
                query: q,
                success: false,
                configured: false,
                results: [],
                message: "Geoapify API key is not configured on the backend (GEOAPIFY_API_KEY).",
              }),
            };
          }
          if (q.includes("coimbatore")) {
            return {
              ok: true,
              json: async () => ({
                query: "Coimbatore",
                success: true,
                configured: true,
                results: [
                  {
                    place_id: "cbe-1",
                    name: "Coimbatore",
                    formatted_address: "Coimbatore, Tamil Nadu, India",
                    lat: 11.0168,
                    lon: 76.9558,
                    attribution: "Geoapify",
                  },
                ],
              }),
            };
          }
          return {
            ok: true,
            json: async () => ({
              query: "Chennai",
              success: true,
              configured: true,
              results: [
                {
                  place_id: "chennai-1",
                  name: "Chennai",
                  formatted_address: "Chennai, Tamil Nadu, India",
                  lat: 13.0827,
                  lon: 80.2707,
                  attribution: "Geoapify",
                },
              ],
            }),
          };
        }
        if (url.includes("/api/navigation/route")) {
          return {
            ok: true,
            json: async () => ({
              route: {
                route_id: "route-1",
                profile: "driving",
                distance_m: 1200,
                duration_s: 240,
                geometry: {
                  type: "LineString",
                  coordinates: [
                    [80.27, 13.08],
                    [76.95, 11.01],
                  ],
                },
                steps: [],
                summary: "NH544",
                traffic_aware: false,
                provider: "osrm",
              },
              alternatives: [],
              traffic_notice: "No live traffic",
            }),
          };
        }
        return { ok: true, json: async () => ({}) };
      })
    );
  });

  it("renders sidebar, mode switches, AI chat, and obtains default GPS origin", async () => {
    render(<App />);
    expect(screen.getByText("NavisAI 3D")).toBeInTheDocument();
    expect(screen.getByText("2D Map")).toBeInTheDocument();
    expect(screen.getByText("3D Globe")).toBeInTheDocument();
    expect(screen.getByText("3D City")).toBeInTheDocument();
    expect(screen.getByText("AI Navigation Assistant")).toBeInTheDocument();
    expect(screen.getByText(/Speed:/)).toBeInTheDocument();

    const originInput = screen.getByRole("combobox", {
      name: "Search starting address, city, or landmark...",
    }) as HTMLInputElement;
    expect(originInput.value).toBe("My Current Location");
    await waitFor(() => {
      expect(screen.getByText(/13\.06040, 80\.24960/)).toBeInTheDocument();
    });
  });

  it("switches right panel tabs cleanly", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getAllByRole("button", { name: "Nearby" })[0]);
    expect(screen.getByText("Nearby Places")).toBeInTheDocument();
    expect(screen.getByText("Hospitals")).toBeInTheDocument();
    expect(screen.getByText("Petrol")).toBeInTheDocument();

    await user.click(screen.getAllByRole("button", { name: "Street" })[0]);
    expect(screen.getByText("Street-Level Imagery")).toBeInTheDocument();
  });

  it("switches between light and dark 2D map styles", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Switch to dark map style" }));
    expect(useNavStore.getState().mapStyle).toBe("dark");

    await user.click(screen.getByRole("button", { name: "Switch to light map style" }));
    expect(useNavStore.getState().mapStyle).toBe("default");
  });

  it("searches origin & destination, supports keyboard selection, plans route, and swaps locations", async () => {
    const user = userEvent.setup();
    render(<App />);

    const originInput = screen.getByRole("combobox", {
      name: "Search starting address, city, or landmark...",
    });
    await user.clear(originInput);
    await user.type(originInput, "Chennai");
    expect(await screen.findByText("Chennai, Tamil Nadu, India")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{Enter}");

    expect(useNavStore.getState().selectedOrigin).toEqual({
      label: "Chennai",
      coord: { lat: 13.0827, lon: 80.2707 },
    });

    const destInput = screen.getByRole("combobox", {
      name: "Search destination, address, or landmark...",
    });
    await user.type(destInput, "Coimbatore");
    expect(await screen.findByText("Coimbatore, Tamil Nadu, India")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{Enter}");

    expect(await screen.findByText("To: Coimbatore")).toBeInTheDocument();
    expect(useNavStore.getState().selectedDestination).toEqual({
      label: "Coimbatore",
      coord: { lat: 11.0168, lon: 76.9558 },
    });
    expect(useNavStore.getState().primaryRoute?.provider).toBe("osrm");

    // Swap origin and destination
    await user.click(
      screen.getByRole("button", { name: "Swap starting position and destination" })
    );
    await waitFor(() => {
      expect(useNavStore.getState().selectedOrigin?.label).toBe("Coimbatore");
      expect(useNavStore.getState().selectedDestination?.label).toBe("Chennai");
    });
  });

  it("shows clear permission error when GPS is denied and allows manual origin without fake coords", async () => {
    installGeolocationMock("denied");
    const user = userEvent.setup();
    render(<App />);

    expect((await screen.findAllByText(/Location permission denied/i)).length).toBeGreaterThanOrEqual(1);
    expect(useNavStore.getState().currentFix).toBeNull();
    expect(useNavStore.getState().selectedOrigin).toBeNull();

    // Selecting destination without valid origin shows clear error and does not invent origin
    const destInput = screen.getByRole("combobox", {
      name: "Search destination, address, or landmark...",
    });
    await user.type(destInput, "Coimbatore");
    expect(await screen.findByText("Coimbatore, Tamil Nadu, India")).toBeInTheDocument();
    await user.keyboard("{ArrowDown}{Enter}");

    const alerts = await screen.findAllByRole("alert");
    expect(alerts.some((el) => /GPS|starting address|Location permission/i.test(el.textContent || ""))).toBe(true);
    expect(useNavStore.getState().primaryRoute).toBeNull();
  });

  it("displays no-results and API configuration error states cleanly", async () => {
    const user = userEvent.setup();
    render(<App />);

    const destInput = screen.getByRole("combobox", {
      name: "Search destination, address, or landmark...",
    });
    await user.type(destInput, "invalidxyz");
    expect(await screen.findByText(/No matching locations found/i)).toBeInTheDocument();

    await user.clear(destInput);
    await user.type(destInput, "keyfail");
    expect(await screen.findByText(/GEOAPIFY_API_KEY/i)).toBeInTheDocument();
  });
});
