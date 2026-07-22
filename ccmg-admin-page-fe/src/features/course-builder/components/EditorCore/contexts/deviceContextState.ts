import { createContext, useContext } from "react";

export type DeviceType = "desktop" | "mobile";

export interface DeviceContextType {
  device: DeviceType;
  setDevice: (device: DeviceType) => void;
  lockMobileDevice: boolean;
}

export const DeviceContext = createContext<DeviceContextType | undefined>(undefined);

export const useDevice = () => {
  const context = useContext(DeviceContext);

  if (!context) {
    throw new Error("useDevice must be used within a DeviceProvider");
  }
  return context;
};
