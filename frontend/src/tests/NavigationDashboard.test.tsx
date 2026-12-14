import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { useNavStore } from "@/stores/useNavStore";

describe("NavigationDashboard", () => {
  beforeEach(() => {
    useNavStore.setState({
      visualizationMode: "2d",
      rightPanelOpen: true,
      rightPanelTab: "assistant",
      sidebarSection: "explore",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
        const url = String(input);
        const payload = url.includes("/api/config/map")
          ? {
          default_center: { lat: 13.0827, lon: 80.2707 },
          default_zoom: 12,
          routing_provider: "OSRM",
          supported_profiles: ["driving", "walking", "cycling"],
          traffic_data_available: false,
          traffic_notice: "No live traffic",
          attribution: {},
          services: { openfreemap: true, cesium: true, geoapify: true, mapillary: false, groq: true },
            }
          : url.includes("/api/geocoding/search")
            ? {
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
              }
            : url.includes("/api/navigation/route")
              ? {
                  route: {
                    route_id: "route-1",
                    profile: "driving",
                    distance_m: 1200,
                    duration_s: 240,
                    geometry: { type: "LineString", coordinates: [[80.27, 13.08], [80.28, 13.09]] },
                    steps: [],
                    summary: "Chennai route",
                    traffic_aware: false,
                    provider: "osrm",
                  },
                  alternatives: [],
                  traffic_notice: "No live traffic",
                }
              : {};
        return { ok: true, json: async () => payload };
      })
    );
  });

  it("renders sidebar, mode switches, AI chat, and bottom telemetry bar", () => {
    render(<App />);
    expect(screen.getByText("NavisAI 3D")).toBeInTheDocument();
    expect(screen.getByText("2D Map")).toBeInTheDocument();
    expect(screen.getByText("3D Globe")).toBeInTheDocument();
    expect(screen.getByText("3D City")).toBeInTheDocument();
    expect(screen.getByText("AI Navigation Assistant")).toBeInTheDocument();
    expect(screen.getByText(/Speed:/)).toBeInTheDocument();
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

  it("searches a real result, supports keyboard selection, and plans its route", async () => {
    const user = userEvent.setup();
    render(<App />);

    const search = screen.getByRole("combobox", {
      name: "Search destination, address, or landmark...",
    });
    await user.type(search, "Chennai");
    expect(await screen.findByText("Chennai, Tamil Nadu, India")).toBeInTheDocument();

    await user.keyboard("{ArrowDown}{Enter}");
    expect(await screen.findByText("To: Chennai")).toBeInTheDocument();
    expect(useNavStore.getState().selectedDestination).toEqual({
      label: "Chennai",
      coord: { lat: 13.0827, lon: 80.2707 },
    });
    expect(useNavStore.getState().primaryRoute?.provider).toBe("osrm");
  });
});
