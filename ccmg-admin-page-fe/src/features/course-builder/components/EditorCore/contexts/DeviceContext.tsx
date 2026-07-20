import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";

type DeviceType = "desktop" | "mobile";

interface DeviceContextType {
  device: DeviceType;
  setDevice: (device: DeviceType) => void;
  lockMobileDevice: boolean;
}

const DeviceContext = createContext<DeviceContextType | undefined>(undefined);

export const DeviceProvider = ({
  children,
  initialDevice = "desktop",
  lockMobileDevice = false,
}: {
  children: ReactNode;
  initialDevice?: DeviceType;
  lockMobileDevice?: boolean;
}) => {
  const [device, setDeviceState] = useState<DeviceType>(
    lockMobileDevice ? "mobile" : initialDevice
  );

  const setDevice = (nextDevice: DeviceType) => {
    setDeviceState(lockMobileDevice ? "mobile" : nextDevice);
  };

  return (
    <DeviceContext.Provider value={{ device, setDevice, lockMobileDevice }}>
      {children}
    </DeviceContext.Provider>
  );
};

export const useDevice = () => {
  const context = useContext(DeviceContext);

  if (!context) {
    throw new Error("useDevice must be used within a DeviceProvider");
  }
  return context;
};
