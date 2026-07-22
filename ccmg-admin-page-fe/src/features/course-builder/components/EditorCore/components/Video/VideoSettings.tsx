import { useNode } from "@craftjs/core";
import { Checkbox } from "antd";
import { Square } from "lucide-react";

import {
  InputSetting,
  LayerSettings,
  RadiusSetting,
  ActionsSetting,
  SettingsSection,
  SelectSetting,
  ImageUploadSetting,
  SettingsTabWrapper,
  BoxShadowSetting,
  ColorSetting,
  SliderSetting,
} from "../../settings/Controls";
import type { EditorComponentProps, EditorRecord } from "../../types";

export const VideoSettings = () => {
  const {
    actions: { setProp },
    url,
    sourceType,
    playIcon,
    aspectRatio,
    autoplay,
    mute,
    loop,
    controls,
    overlayImage,
    width,
    height,
    borderRadius,
    boxShadow,
    zIndex,
    elementActions,
  } = useNode((node) => ({
    url: node.data.props.content?.url,
    sourceType: node.data.props.content?.sourceType,
    playIcon: node.data.props.content?.playIcon,
    aspectRatio: node.data.props.layout?.aspectRatio,
    autoplay: node.data.props.content?.autoplay,
    mute: node.data.props.content?.mute,
    loop: node.data.props.content?.loop,
    controls: node.data.props.content?.controls,
    overlayImage: node.data.props.content?.overlayImage,
    width: node.data.props.layout?.width,
    height: node.data.props.layout?.height,
    borderRadius: node.data.props.style?.default?.borderRadius,
    boxShadow: node.data.props.style?.default?.boxShadow,
    zIndex: node.data.props.style?.default?.zIndex,
    elementActions: node.data.props.content?.actions,
  }));

  const initContent = (props: EditorComponentProps): EditorRecord => {
    if (!props.content) props.content = {};
    return props.content;
  };

  const initLayout = (props: EditorComponentProps): EditorRecord => {
    if (!props.layout) props.layout = {};
    return props.layout;
  };

  const initStyle = (props: EditorComponentProps): EditorRecord => {
    if (!props.style) props.style = {};
    if (!props.style.default) props.style.default = {};
    return props.style.default;
  };

  const initPlayIcon = (content: EditorRecord): EditorRecord => {
    if (!content.playIcon || typeof content.playIcon !== "object") {
      content.playIcon = {};
    }
    return content.playIcon as EditorRecord;
  };

  // CONTENT TAB
  const contentTab = (
    <div className="space-y-5">
      {/* Source Type */}
      <SelectSetting
        label="Source Type"
        value={sourceType || "youtube"}
        options={[
          { value: "youtube", label: "YouTube" },
          { value: "vimeo", label: "Vimeo" },
          { value: "none", label: "Self Hosted" },
        ]}
        onChange={(val) =>
          setProp((props: EditorComponentProps) => {
            const content = initContent(props);
            content.sourceType = val;
          })
        }
      />

      {/* Video URL */}
      <InputSetting
        label="Video URL"
        value={url}
        placeholder={
          sourceType === "vimeo"
            ? "https://vimeo.com/123456789"
            : sourceType === "custom" || sourceType === "none"
              ? "https://example.com/video.mp4"
              : "https://www.youtube.com/watch?v=..."
        }
        onChange={(val) =>
          setProp((props: EditorComponentProps) => {
            const content = initContent(props);
            content.url = val;
          })
        }
      />

      {/* Video Options */}
      <div className="space-y-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
        <p className="text-xs font-semibold text-gray-700 uppercase">
          Video Options
        </p>

        <div className="space-y-2">
          <Checkbox
            checked={autoplay}
            onChange={(e) =>
              setProp((props: EditorComponentProps) => {
                const content = initContent(props);
                content.autoplay = e.target.checked;
              })
            }
          >
            <span className="text-xs">
              Autoplay <span className="text-gray-400">(requires Mute)</span>
            </span>
          </Checkbox>

          <Checkbox
            checked={mute}
            onChange={(e) =>
              setProp((props: EditorComponentProps) => {
                const content = initContent(props);
                content.mute = e.target.checked;
              })
            }
          >
            <span className="text-xs">Mute (Tắt tiếng)</span>
          </Checkbox>

          <Checkbox
            checked={loop}
            onChange={(e) =>
              setProp((props: EditorComponentProps) => {
                const content = initContent(props);
                content.loop = e.target.checked;
              })
            }
          >
            <span className="text-xs">Loop (Lặp lại)</span>
          </Checkbox>

          <Checkbox
            checked={controls}
            onChange={(e) =>
              setProp((props: EditorComponentProps) => {
                const content = initContent(props);
                content.controls = e.target.checked;
              })
            }
          >
            <span className="text-xs">Show Player Controls</span>
          </Checkbox>
        </div>
      </div>
    </div>
  );

  // STYLE TAB
  const styleTab = (
    <div className="space-y-5">
      {/* Aspect Ratio */}
      <SelectSetting
        label="Aspect Ratio"
        value={aspectRatio}
        options={[
          { value: "16/9", label: "16:9 (Standard)" },
          { value: "4/3", label: "4:3 (Classic)" },
          { value: "1/1", label: "1:1 (Square)" },
          { value: "21/9", label: "21:9 (Cinematic)" },
          { value: "9/16", label: "9:16 (Vertical)" },
        ]}
        onChange={(val) =>
          setProp((props: EditorComponentProps) => {
            const layout = initLayout(props);
            layout.aspectRatio = val;
          })
        }
      />

      {/* Image Overlay (Lazy Load) */}
      <SettingsSection
        title="Image Overlay (Lazy Load)"
        icon={<Square size={14} />}
        defaultExpanded={true}
      >
        <p className="text-xs text-gray-500 mb-3">
          Đặt ảnh bìa riêng. Video chỉ load khi click vào ảnh → Tối ưu tốc độ
          trang!
        </p>
        {/* Overlay Image */}
        <ImageUploadSetting
          label="Overlay Image (Thumbnail)"
          value={overlayImage}
          onChange={(val) =>
            setProp((props: EditorComponentProps) => {
              const content = initContent(props);
              content.overlayImage = val;
            })
          }
        />

        {/* Play Icon Settings - Only show when overlay image exists */}
        {overlayImage && (
          <>
            <SelectSetting
              label="Icon Style"
              value={playIcon?.style || "default"}
              options={[
                { value: "default", label: "Default" },
                { value: "circle", label: "Circle" },
                { value: "outline", label: "Outline" },
                { value: "minimal", label: "Minimal" },
                { value: "none", label: "None" },
              ]}
              onChange={(val) =>
                setProp((props: EditorComponentProps) => {
                  const playIconRecord = initPlayIcon(initContent(props));
                  playIconRecord.style = val;
                })
              }
            />
            {playIcon?.style !== "none" && (
              <>
                <ColorSetting
                  label="Icon Color"
                  value={playIcon?.color || "#ffffff"}
                  onChange={(val) =>
                    setProp((props: EditorComponentProps) => {
                      const playIconRecord = initPlayIcon(initContent(props));
                      playIconRecord.color = val;
                    })
                  }
                />
                <SliderSetting
                  label="Icon Size"
                  value={playIcon?.size || 64}
                  min={32}
                  max={128}
                  onChange={(val) =>
                    setProp((props: EditorComponentProps) => {
                      const playIconRecord = initPlayIcon(initContent(props));
                      playIconRecord.size = val;
                    })
                  }
                />
              </>
            )}
          </>
        )}
      </SettingsSection>

      {/* Appearance */}
      <SettingsSection
        title="Appearance"
        icon={<Square size={14} />}
        defaultExpanded={false}
      >
        <InputSetting
          label="Width"
          value={width}
          onChange={(val) =>
            setProp((props: EditorComponentProps) => {
              const layout = initLayout(props);
              layout.width = val;
            })
          }
        />
        <InputSetting
          label="Height"
          value={height}
          onChange={(val) =>
            setProp((props: EditorComponentProps) => {
              const layout = initLayout(props);
              layout.height = val;
            })
          }
        />
        <RadiusSetting
          label="Border Radius"
          values={borderRadius}
          onChange={(val) =>
            setProp((props: EditorComponentProps) => {
              const style = initStyle(props);
              style.borderRadius = val;
            })
          }
        />
        <BoxShadowSetting
          label="Box Shadow"
          value={boxShadow || "none"}
          onChange={(val) =>
            setProp((props: EditorComponentProps) => {
              const style = initStyle(props);
              style.boxShadow = val;
            })
          }
        />
      </SettingsSection>
    </div>
  );

  // ADVANCED TAB
  const advancedTab = (
    <div className="space-y-5">
      <LayerSettings zIndex={zIndex} />
      <ActionsSetting
        value={elementActions}
        onChange={(val) =>
          setProp((props: EditorComponentProps) => {
            const content = initContent(props);
            content.actions = val;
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
