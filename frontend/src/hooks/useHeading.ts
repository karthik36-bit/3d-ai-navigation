import { useEffect } from "react";
import { useNavStore } from "@/stores/useNavStore";

interface DeviceOrientationEventWithCompass extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
}

export function useHeading() {
  const currentFix = useNavStore((s) => s.currentFix);
  const setDeviceHeadingDeg = useNavStore((s) => s.setDeviceHeadingDeg);

  useEffect(() => {
    if (currentFix?.heading != null && Number.isFinite(currentFix.heading)) {
      setDeviceHeadingDeg(currentFix.heading);
    }
  }, [currentFix?.heading, setDeviceHeadingDeg]);

  useEffect(() => {
    const handleOrientation = (event: Event) => {
      const e = event as DeviceOrientationEventWithCompass;
      if (typeof e.webkitCompassHeading === "number") {
        setDeviceHeadingDeg(e.webkitCompassHeading);
      } else if (typeof e.alpha === "number" && e.absolute) {
        setDeviceHeadingDeg((360 - e.alpha) % 360);
      }
    };

    window.addEventListener("deviceorientationabsolute", handleOrientation);
    window.addEventListener("deviceorientation", handleOrientation);
    return () => {
      window.removeEventListener("deviceorientationabsolute", handleOrientation);
      window.removeEventListener("deviceorientation", handleOrientation);
    };
  }, [setDeviceHeadingDeg]);
}
