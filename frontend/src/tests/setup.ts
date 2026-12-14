import "@testing-library/jest-dom";
import { vi } from "vitest";

// Mock scrollIntoView for jsdom
Element.prototype.scrollIntoView = vi.fn();

// Mock maplibre-gl so component tests run cleanly in jsdom without WebGL
vi.mock("maplibre-gl", () => {
  class MockMarker {
    setLngLat() {
      return this;
    }
    setPopup() {
      return this;
    }
    addTo() {
      return this;
    }
    remove() {}
  }
  class MockPopup {
    setText() {
      return this;
    }
  }
  class MockLngLatBounds {
    extend() {
      return this;
    }
  }
  class MockMap {
    addControl() {}
    on() {}
    remove() {}
    flyTo() {}
    fitBounds() {}
    setStyle() {}
    isStyleLoaded() {
      return false;
    }
    getZoom() {
      return 12;
    }
  }
  return {
    default: {
      Map: MockMap,
      Marker: MockMarker,
      Popup: MockPopup,
      LngLatBounds: MockLngLatBounds,
      NavigationControl: vi.fn(),
      AttributionControl: vi.fn(),
    },
  };
});
