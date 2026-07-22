import type React from "react";
import { Video } from "../../components";
import {
  Play,
  VolumeX,
  Smartphone,
  MonitorPlay,
} from "lucide-react";
import type { TemplateItem, TemplateStyleState } from "./types";

const BASE_PROPS = {
  url: "", // Để trống để hiện placeholder
  aspectRatio: "16/9",
  autoplay: false,
  mute: false,
  loop: false,
  controls: true,
  width: "100%",
  borderRadius: { tl: 0, tr: 0, bl: 0, br: 0 },
  boxShadow: "none",
  opacity: 100,
  zIndex: 10,
};

// type defination
type VideoConfig = {
  name: string;
  category: string;
  icon?: React.ReactNode;
  props?: TemplateStyleState<typeof BASE_PROPS & { overlayImage?: string }>;
};

// helper function
const createVideoTemplate = (config: VideoConfig) => {
  const mergedProps = {
    ...BASE_PROPS,
    ...config.props,
  };

  // Construct nested props for Craft.js to persist correctly
  const videoProps = {
    content: {
      url: mergedProps.url,
      autoplay: mergedProps.autoplay,
      mute: mergedProps.mute,
      loop: mergedProps.loop,
      controls: mergedProps.controls,
      overlayImage: mergedProps.overlayImage,
      actions: [],
      isNew: true,
    },
    layout: {
      width: mergedProps.width,
      aspectRatio: mergedProps.aspectRatio,
      height: "auto",
    },
    style: {
      default: {
        borderRadius: mergedProps.borderRadius,
        boxShadow: mergedProps.boxShadow,
        zIndex: mergedProps.zIndex,
      },
    },
  };

  // component video
  const component = <Video {...videoProps} />;

  // thumbnail
  const thumbnail = (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#1f2937",
        position: "relative",
        overflow: "hidden",

        aspectRatio: mergedProps.aspectRatio.replace(":", "/"),

        borderTopLeftRadius: `${mergedProps.borderRadius?.tl || 0}px`,
        borderTopRightRadius: `${mergedProps.borderRadius?.tr || 0}px`,
        borderBottomRightRadius: `${mergedProps.borderRadius?.br || 0}px`,
        borderBottomLeftRadius: `${mergedProps.borderRadius?.bl || 0}px`,

        boxShadow:
          mergedProps.boxShadow !== "none" ? mergedProps.boxShadow : undefined,
      }}
    >
      {mergedProps.overlayImage ? (
        <div
          className="absolute inset-0 bg-cover bg-center opacity-60"
          style={{ backgroundImage: `url(${mergedProps.overlayImage})` }}
        />
      ) : (
        // Gradient nhẹ nếu không có ảnh
        <div className="absolute inset-0 bg-gradient-to-tr from-gray-900 to-gray-700" />
      )}
      <div className="z-10 w-8 h-8 rounded-full bg-white/20 backdrop-blur-sm border border-white/50 flex items-center justify-center">
        <Play size={14} className="text-white ml-0.5" fill="currentColor" />
      </div>

      {/* Thanh tiến trình giả (Fake controls) */}
      {mergedProps.controls && (
        <div className="absolute bottom-2 left-2 right-2 h-1 bg-gray-600 rounded-full overflow-hidden">
          <div className="w-1/3 h-full bg-red-600"></div>
        </div>
      )}

      {/* Icon góc (Mute/Loop...) */}
      {config.icon && (
        <div className="absolute top-1 right-1 bg-black/50 p-1 rounded">
          {config.icon}
        </div>
      )}
    </div>
  );
  return { component, thumbnail };
};

// video templates
const VIDEO_TEMPLATES: VideoConfig[] = [
  // --- NHÓM 1: BASIC PLAYERS ---
  {
    category: "Standard Players",
    name: "Youtube Default",
    props: {
      aspectRatio: "16/9",
      controls: true,
    },
    icon: <MonitorPlay size={10} className="text-white" />,
  },
  {
    category: "Standard Players",
    name: "Rounded Player",
    props: {
      aspectRatio: "16/9",
      borderRadius: { tl: 12, tr: 12, bl: 12, br: 12 },
      boxShadow:
        "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)",
    },
  },
  {
    category: "Standard Players",
    name: "Shorts / TikTok",
    props: {
      aspectRatio: "9/16", // Tỷ lệ dọc
      width: "250px", // Mặc định bé hơn
      borderRadius: { tl: 16, tr: 16, bl: 16, br: 16 },
    },
    icon: <Smartphone size={10} className="text-white" />,
  },
  {
    category: "Standard Players",
    name: "Square Video",
    props: {
      aspectRatio: "1/1",
      borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
    },
  },

  // --- NHÓM 2: STYLES & EFFECTS ---
  {
    category: "Effects",
    name: "Soft Shadow",
    props: {
      borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
      boxShadow:
        "0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)",
    },
  },
  {
    category: "Effects",
    name: "3D Lift",
    props: {
      borderRadius: { tl: 0, tr: 0, bl: 0, br: 0 },
      boxShadow: "10px 10px 0px #000000", // Bóng cứng
    },
  },

  // --- NHÓM 3: BEHAVIORS (Hành vi) ---
  {
    category: "Behavior",
    name: "Autoplay Muted",
    icon: <VolumeX size={10} className="text-white" />,
    props: {
      autoplay: true,
      mute: true,
      loop: true,
      controls: false, // Ẩn điều khiển
      borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
    },
  },
  {
    category: "Behavior",
    name: "Cover Overlay",
    props: {
      // Dùng ảnh placeholder làm bìa
      overlayImage:
        "https://via.placeholder.com/640x360/111827/ffffff?text=COVER+IMAGE",
      borderRadius: { tl: 8, tr: 8, bl: 8, br: 8 },
    },
  },
];

// export video templates groups
export const VideoTemplateGroups = Object.entries(
  VIDEO_TEMPLATES.reduce((acc, config) => {
    if (!acc[config.category]) {
      acc[config.category] = [];
    }
    const { component, thumbnail } = createVideoTemplate(config);
    acc[config.category].push({
      name: config.name,
      component: component,
      thumbnail: thumbnail,
    });
    return acc;
  }, {} as Record<string, TemplateItem[]>)
).map(([category, items]) => ({
  category,
  items,
}));
