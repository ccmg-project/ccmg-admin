import { useNode } from "@craftjs/core";

import { useDevice } from "../contexts/DeviceContext";

export const useResponsiveProp = (prop: string) => {
  const { device } = useDevice();

  const {
    actions: { setProp },
    propValue,
  } = useNode((node) => {
    const props = node.data.props;
    const styleDefault = props.style?.default || {};
    const layoutMobile = props.layout?.mobile || {};

    let value;

    if (device === "mobile") {
      // Mobile preference: mobile override > desktop default
      value =
        layoutMobile[prop] !== undefined
          ? layoutMobile[prop]
          : styleDefault[prop];
    } else {
      // Desktop: always style.default
      value = styleDefault[prop];
    }

    return {
      propValue: value,
    };
  });

  // hàm set value
  const setValue = (value: any) => {
    setProp((props: any) => {
      if (device === "mobile") {
        if (!props.layout) props.layout = {};
        if (!props.layout.mobile) props.layout.mobile = {};
        props.layout.mobile[prop] = value;
        // Cleanup legacy mobile prop
        if (props.mobile) {
          delete props.mobile;
        }
      } else {
        if (!props.style) props.style = {};
        if (!props.style.default) props.style.default = {};
        props.style.default[prop] = value;
      }
    }, 500);
  };

  return {
    device,
    propValue,
    setValue,
  };
};
