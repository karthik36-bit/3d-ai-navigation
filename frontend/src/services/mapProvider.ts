export type MapStyleName = "default" | "dark";

export interface MapProviderConfig {
  name: string;
  styles: {
    default: string;
    dark?: string;
  };
  attribution: string;
}

const mapProviders: Record<string, MapProviderConfig> = {
  openfreemap: {
    name: "OpenFreeMap",
    styles: {
      default: "https://tiles.openfreemap.org/styles/liberty",
      dark: "https://tiles.openfreemap.org/styles/dark",
    },
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> · <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>',
  },
};

const configuredProvider = (import.meta.env.VITE_MAP_PROVIDER || "openfreemap").trim();

export const mapProvider = mapProviders[configuredProvider];

if (!mapProvider) {
  throw new Error(`Unsupported map provider "${configuredProvider}".`);
}
