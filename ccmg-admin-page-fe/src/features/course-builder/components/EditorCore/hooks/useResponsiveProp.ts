import { useNode } from "@craftjs/core";

import { useDevice } from "../contexts/deviceContextState";
import {
  isEditorRecord,
  type EditorComponentProps,
  type EditorDynamicValue,
  type EditorRecord,
} from "../types";

const getDefaultStyleProps = (props: EditorComponentProps): EditorRecord => {
  if (!props.style) props.style = {};
  if (!props.style.default) props.style.default = {};
  return props.style.default;
};

const getLayoutProps = (props: EditorComponentProps): EditorRecord => {
  if (!isEditorRecord(props.layout)) props.layout = {};
  return props.layout;
};

const getMobileLayoutProps = (props: EditorComponentProps): EditorRecord => {
  const layout = getLayoutProps(props);
  if (!isEditorRecord(layout.mobile)) layout.mobile = {};
  return layout.mobile;
};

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
  const setValue = (value: EditorDynamicValue) => {
    setProp((props: EditorComponentProps) => {
      if (device === "mobile") {
        getMobileLayoutProps(props)[prop] = value;
        // Cleanup legacy mobile prop
        if (props.mobile) {
          delete props.mobile;
        }
      } else {
        getDefaultStyleProps(props)[prop] = value;
      }
    }, 500);
  };

  return {
    device,
    propValue,
    setValue,
  };
};
