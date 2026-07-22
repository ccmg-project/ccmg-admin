import {
  useState,
  type ReactNode,
} from "react";
import { DeviceContext, type DeviceType } from "./deviceContextState";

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
