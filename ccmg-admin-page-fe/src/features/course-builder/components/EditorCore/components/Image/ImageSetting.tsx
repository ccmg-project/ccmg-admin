import { useNode } from "@craftjs/core";
import { Square, Sliders } from "lucide-react";

import {
  InputSetting,
  SelectSetting,
  LayerSettings,
  ImageUploadSetting,
  RadiusSetting,
  ActionsSetting,
  SliderSetting,
  BoxShadowSetting,
  SettingsTabWrapper,
  SettingsSection,
  ColorSetting,
} from "../../settings/Controls";
import { useResponsiveProp } from "../../hooks/useResponsiveProp";
import { useDevice } from "../../contexts/DeviceContext";

export const ImageSettings = () => {
  const { device } = useDevice();
  const {
    actions: { setProp },
    src,
    alt,
    caption,
    width,
    height,
    fullBleed,
    elementActions,
  } = useNode((node) => ({
    src: node.data.props.content?.src,
    alt: node.data.props.content?.alt,
    caption: node.data.props.content?.caption,
    width:
      device === "mobile"
        ? node.data.props.layout?.mobile?.width || node.data.props.layout?.width
        : node.data.props.layout?.width,
    height:
      device === "mobile"
        ? node.data.props.layout?.mobile?.height || node.data.props.layout?.height
        : node.data.props.layout?.height,
    fullBleed:
      device === "mobile"
        ? node.data.props.layout?.mobile?.fullBleed || false
        : node.data.props.layout?.fullBleed || false,
    elementActions: node.data.props.content?.actions,
  }));

  // ------ Responsive props  ----- //
  const { propValue: borderRadius, setValue: setBorderRadius } =
    useResponsiveProp("borderRadius");
  const { propValue: objectFit, setValue: setObjectFit } =
    useResponsiveProp("objectFit");
  const { propValue: zIndex } = useResponsiveProp("zIndex");
  const { propValue: boxShadow, setValue: setBoxShadow } =
    useResponsiveProp("boxShadow");
  const { propValue: opacity, setValue: setOpacity } =
    useResponsiveProp("opacity");
  const { propValue: borderWidth, setValue: setBorderWidth } =
    useResponsiveProp("borderWidth");
  const { propValue: borderStyle, setValue: setBorderStyle } =
    useResponsiveProp("borderStyle");
  const { propValue: borderColor, setValue: setBorderColor } =
    useResponsiveProp("borderColor");

  const setLayoutValue = (key: "width" | "height", value: string) => {
    setProp((props: any) => {
      if (!props.layout) props.layout = {};

      if (device === "mobile") {
        if (!props.layout.mobile) props.layout.mobile = {};
        props.layout.mobile[key] = value;
        if (key === "width") props.layout.mobile.fullBleed = false;
        if (props.mobile) delete props.mobile;
        return;
      }

      props.layout[key] = value;
      if (key === "width") props.layout.fullBleed = false;
      if (props.style?.default?.[key] !== undefined) {
        delete props.style.default[key];
      }
    }, 500);
  };

  const setFullWidthLayout = () => {
    setProp((props: any) => {
      if (!props.layout) props.layout = {};

      if (device === "mobile") {
        if (!props.layout.mobile) props.layout.mobile = {};
        props.layout.mobile.width = "100%";
        props.layout.mobile.left = "0px";
        props.layout.mobile.fullBleed = false;
        if (props.mobile) delete props.mobile;
      } else {
        props.layout.width = "100%";
        props.layout.left = "0px";
        props.layout.fullBleed = false;
      }

      if (props.style?.default?.width !== undefined) {
        delete props.style.default.width;
      }
    }, 500);
  };

  const setEdgeToEdgeLayout = () => {
    setProp((props: any) => {
      if (!props.layout) props.layout = {};

      if (device === "mobile") {
        if (!props.layout.mobile) props.layout.mobile = {};
        props.layout.mobile.width = "100%";
        props.layout.mobile.left = "0px";
        props.layout.mobile.fullBleed = true;
        if (props.mobile) delete props.mobile;
      } else {
        props.layout.width = "100%";
        props.layout.left = "0px";
        props.layout.fullBleed = true;
      }

      if (props.style?.default?.width !== undefined) {
        delete props.style.default.width;
      }
    }, 500);
  };

  const applySizePreset = (preset: "full" | "bleed" | "autoHeight" | "banner" | "square") => {
    if (preset === "full") {
      setFullWidthLayout();
      return;
    }

    if (preset === "bleed") {
      setEdgeToEdgeLayout();
      return;
    }

    if (preset === "autoHeight") {
      setLayoutValue("height", "auto");
      setObjectFit("contain");
      return;
    }

    if (preset === "banner") {
      setFullWidthLayout();
      setLayoutValue("height", device === "mobile" ? "180px" : "360px");
      setObjectFit("cover");
      return;
    }

    setLayoutValue("width", device === "mobile" ? "180px" : "300px");
    setLayoutValue("height", device === "mobile" ? "180px" : "300px");
    setObjectFit("cover");
  };

  const activePreset =
    fullBleed
      ? "bleed"
      : width === "100%" && objectFit === "cover" && (height === "180px" || height === "360px")
        ? "banner"
        : height === "auto"
          ? "autoHeight"
          : width === "100%"
            ? "full"
            : width === height && (width === "180px" || width === "300px")
              ? "square"
              : null;

  const getPresetButtonClass = (preset: typeof activePreset | "bleed") =>
    `h-8 rounded border text-xs font-medium transition-colors ${
      activePreset === preset
        ? "border-blue-500 bg-blue-50 text-blue-700 shadow-sm"
        : "border-gray-200 bg-white text-gray-700 hover:border-blue-400 hover:text-blue-600"
    }`;

  // CONTENT TAB
  const contentTab = (
    <div className="space-y-5">
      {/* Image Source */}
      <ImageUploadSetting
        label="Upload Image"
        value={src}
        onChange={(val) =>
          setProp((props: any) => {
            if (!props.content) props.content = {};
            props.content.src = val;
          })
        }
      />
      <InputSetting
        label="Alt text"
        value={alt}
        placeholder="Image description"
        onChange={(val) =>
          setProp((props: any) => {
            if (!props.content) props.content = {};
            props.content.alt = val;
          })
        }
      />

      <InputSetting
        label="Caption"
        value={caption}
        placeholder="Image caption"
        onChange={(val) =>
          setProp((props: any) => {
            if (!props.content) props.content = {};
            props.content.caption = val;
          })
        }
      />
    </div>
  );

  // STYLE TAB
  const styleTab = (
    <div className="space-y-5">
      {/* Size & Dimensions */}
      <SettingsSection
        title="Size & Dimensions"
        icon={<Square size={14} />}
        defaultExpanded={true}
      >
        <div className="grid grid-cols-2 gap-2 mb-3">
          <button
            type="button"
            className={getPresetButtonClass("full")}
            onClick={() => applySizePreset("full")}
          >
            Full width
          </button>
          <button
            type="button"
            className={getPresetButtonClass("bleed")}
            onClick={() => applySizePreset("bleed")}
          >
            Edge to edge
          </button>
          <button
            type="button"
            className={getPresetButtonClass("autoHeight")}
            onClick={() => applySizePreset("autoHeight")}
          >
            Auto height
          </button>
          <button
            type="button"
            className={getPresetButtonClass("banner")}
            onClick={() => applySizePreset("banner")}
          >
            Banner
          </button>
          <button
            type="button"
            className={getPresetButtonClass("square")}
            onClick={() => applySizePreset("square")}
          >
            Square
          </button>
        </div>
        <InputSetting
          label="Width"
          value={width}
          onChange={(val) => setLayoutValue("width", val)}
        />
        <InputSetting
          label="Height"
          value={height}
          onChange={(val) => setLayoutValue("height", val)}
        />
        <SelectSetting
          label="Object Fit"
          value={objectFit}
          options={[
            { value: "cover", label: "Cover" },
            { value: "contain", label: "Contain" },
            { value: "fill", label: "Fill" },
            { value: "none", label: "None" },
          ]}
          onChange={setObjectFit}
        />
      </SettingsSection>

      {/* Opacity (Normal/Hover) */}
      <SettingsSection
        title="Opacity"
        icon={<Sliders size={14} />}
        defaultExpanded={false}
      >
        <SliderSetting
          label="Opacity (Normal)"
          value={opacity}
          min={0}
          max={100}
          defaultValue={100}
          onChange={setOpacity}
        />
        <p className="text-xs text-gray-500 italic">TODO: Opacity on Hover</p>
      </SettingsSection>

      {/* CSS Filters */}
      <SettingsSection
        title="CSS Filters"
        icon={<Sliders size={14} />}
        defaultExpanded={false}
      >
        <p className="text-xs text-gray-500 italic">TODO: Blur (0-10px)</p>
        <p className="text-xs text-gray-500 italic">
          TODO: Brightness (0-200%)
        </p>
        <p className="text-xs text-gray-500 italic">TODO: Contrast (0-200%)</p>
        <p className="text-xs text-gray-500 italic">
          TODO: Saturation (0-200%)
        </p>
        <p className="text-xs text-gray-500 italic">
          TODO: Hue Rotate (0-360deg)
        </p>
      </SettingsSection>

      {/* Border & Radius */}
      <SettingsSection
        title="Border & Radius"
        icon={<Square size={14} />}
        defaultExpanded={false}
      >
        <RadiusSetting
          label="Border Radius"
          values={borderRadius}
          onChange={setBorderRadius}
        />
        <SliderSetting
          label="Border Width"
          value={borderWidth}
          min={0}
          max={10}
          defaultValue={0}
          onChange={setBorderWidth}
        />
        <SelectSetting
          label="Border Style"
          value={borderStyle}
          options={[
            {
              value: "solid",
              label: (
                <div className="flex justify-center items-center w-full min-w-[100px] h-6">
                  <div className="w-full border-b-2 border-solid border-black"></div>
                </div>
              ),
            },
            {
              value: "dashed",
              label: (
                <div className="flex justify-center items-center w-full min-w-[100px] h-6">
                  <div className="w-full border-b-2 border-dashed border-black"></div>
                </div>
              ),
            },
            {
              value: "dotted",
              label: (
                <div className="flex justify-center items-center w-full min-w-[100px] h-6">
                  <div className="w-full border-b-[3px] border-dotted border-black"></div>
                </div>
              ),
            },
            {
              value: "double",
              label: (
                <div className="flex justify-center items-center w-full min-w-[100px] h-6">
                  <div className="w-full border-b-4 border-double border-black"></div>
                </div>
              ),
            },
          ]}
          onChange={setBorderStyle}
        />
        <ColorSetting
          label="Border Color"
          value={borderColor}
          onChange={setBorderColor}
        />
      </SettingsSection>

      {/* Box Shadow */}
      <BoxShadowSetting
        label="Box Shadow"
        value={boxShadow || "none"}
        onChange={setBoxShadow}
      />
    </div>
  );

  // ADVANCED TAB
  const advancedTab = (
    <div className="space-y-5">
      {/* Z-Index / ID / Classes */}
      <LayerSettings zIndex={zIndex} />

      {/* Actions */}
      <ActionsSetting
        value={elementActions}
        onChange={(val) =>
          setProp((props: any) => {
            if (!props.content) props.content = {};
            props.content.actions = val;
          })
        }
      />
    </div>
  );

  return (
    <SettingsTabWrapper
      content={contentTab}
      style={styleTab}
      advanced={advancedTab}
    />
  );
};
