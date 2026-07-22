import { useState } from "react";
import { useNode, useEditor } from "@craftjs/core";
import {
  CirclePlay,
  Play,
  Video as VideoIcon,
} from "lucide-react";

import { VideoSettings } from "./VideoSettings";
import { useDropAutoPosition } from "../../hooks/useDropAutoPosition";
import { useActionHandler } from "../../hooks/useActionHandler";
import { useDevice } from "../../contexts/deviceContextState";
import { resolveStyles } from "../../utils/styleResolver";
import { useData } from "../../contexts/dataContextState";
import { parseText } from "../../utils/textParser";
import type { EditorComponentProps } from "../../types";

export const Video = (props: EditorComponentProps) => {
  const { device } = useDevice();
  const activeProps = resolveStyles(props, device, false);

  const {
    isNew = false,
    url,
    sourceType = "youtube", // youtube | vimeo | none
    playIcon = {
      style: "default", // default | outline | circle | none
      color: "#ffffff",
      size: 64,
    },
    aspectRatio,
    autoplay,
    mute,
    loop,
    controls,
    overlayImage,
    width,
    borderRadius,
    boxShadow,
    elementId,
    top,
    left,
    zIndex,
    actions,
  } = activeProps;
  const {
    id,
    connectors: { connect, drag: _drag },
  } = useNode();
  useDropAutoPosition(isNew);

  // Layout mode check
  const { enabled, actions: editorActions } = useEditor((state) => ({
    enabled: state.options.enabled,
  }));

  const mode = enabled ? "edit" : "preview";
  const onSelect = () => {
    if (enabled) editorActions.selectNode(id);
  };

  const { style: actionStyle, ...events } = useActionHandler(
    actions || [],
    mode,
    onSelect,
  );

  const [isPlaying, setIsPlaying] = useState(false);
  const userData = useData();
  const displayUrl = parseText(url, userData);

  // render play icon
  const renderPlayIcon = () => {
    if (playIcon.style === "none") return null;
    const iconSize = playIcon.size || 64;
    const iconColor = playIcon.color || "#ffffff";

    if (playIcon.style === "default") {
      return (
        <div
          className="rounded-full flex items-center justify-center transition-transform group-hover:scale-110 shadow-lg backdrop-blur-sm"
          style={{
            width: iconSize,
            height: iconSize,
            backgroundColor: "rgba(255,255,255,0.25)",
            border: "1px solid rgba(255,255,255,0.5)",
          }}
        >
          <Play
            size={iconSize * 0.5}
            fill="white"
            className="text-white ml-1"
          />
        </div>
      );
    }

    // Style: Circle (Icon tròn đặc)
    if (playIcon.style === "circle") {
      return (
        <div className="transition-transform group-hover:scale-110 drop-shadow-md">
          <CirclePlay
            size={iconSize}
            color={iconColor}
            fill={iconColor}
            className="text-white"
          />
        </div>
      );
    }

    // Style: Outline (Icon nét mảnh)
    if (playIcon.style === "outline") {
      return (
        <div className="transition-transform group-hover:scale-110 drop-shadow-md">
          <CirclePlay size={iconSize} color={iconColor} strokeWidth={1.5} />
        </div>
      );
    }

    // Style: Minimal (Chỉ có hình tam giác)
    if (playIcon.style === "minimal") {
      return (
        <div className="transition-transform group-hover:scale-110 drop-shadow-md">
          <Play size={iconSize} fill={iconColor} color={iconColor} />
        </div>
      );
    }

    return null;
  };

  const getEmbedUrl = (url: string) => {
    if (!url) return "";

    // YouTube
    if (sourceType === "youtube") {
      const videoId = url.includes("youtu.be")
        ? url.split("youtu.be/")[1]?.split("?")[0]
        : url.split("v=")[1]?.split("&")[0];

      if (!videoId) return url;

      return `https://www.youtube.com/embed/${videoId}?autoplay=${
        autoplay ? 1 : 0
      }&mute=${mute ? 1 : 0}&loop=${loop ? 1 : 0}&controls=${controls ? 1 : 0}`;
    }

    // Vimeo
    if (sourceType === "vimeo") {
      const videoId = url.split("vimeo.com/")[1]?.split("?")[0];

      if (!videoId) return url;

      return `https://player.vimeo.com/video/${videoId}?autoplay=${
        autoplay ? 1 : 0
      }&muted=${mute ? 1 : 0}&loop=${loop ? 1 : 0}&controls=${
        controls ? 1 : 0
      }`;
    }

    return url;
  };

  const embedUrl = getEmbedUrl(displayUrl);

  return (
    <div
      ref={(ref) => {
        if (ref) connect(ref);
      }}
      id={elementId || undefined}
      className={`absolute cursor-move ${
        enabled
          ? "hover:border-blue-500 hover:border-dashed"
          : ""
      }`}
      style={{
        top,
        left,
        width: width || "100%",
        aspectRatio: aspectRatio || "16/9",
        zIndex: zIndex || 10,
        ...actionStyle,
      }}
      {...events}
    >
      <div
        className="relative w-full h-full overflow-hidden"
        style={{
          borderTopLeftRadius: `${borderRadius?.tl || 0}px`,
          borderTopRightRadius: `${borderRadius?.tr || 0}px`,
          borderBottomRightRadius: `${borderRadius?.br || 0}px`,
          borderBottomLeftRadius: `${borderRadius?.bl || 0}px`,
          boxShadow: boxShadow !== "none" ? boxShadow : undefined,
        }}
      >
        {enabled && (
          <div className="absolute inset-0 w-full h-full z-[9999] bg-transparent" />
        )}
        {overlayImage && !isPlaying ? (
          // Image Overlay with Play Button (Lazy Load)
          <div
            className="relative w-full h-full cursor-pointer group"
            onClick={() => setIsPlaying(true)}
          >
            <img
              src={overlayImage}
              alt="Video thumbnail"
              className="w-full h-full object-cover"
            />
            {/* Play Icon Overlay */}
            <div className="absolute inset-0 flex items-center justify-center bg-black/30 group-hover:bg-black/40 transition-all">
              {renderPlayIcon()}
            </div>
          </div>
        ) : (
          // Video Player
          <>
            {displayUrl.endsWith(".mp4") || displayUrl.endsWith(".webm") ? (
              <video
                src={displayUrl}
                autoPlay={autoplay}
                muted={mute}
                loop={loop}
                controls={controls}
                className={`w-full h-full ${
                  enabled ? "pointer-events-none" : ""
                }`}
              />
            ) : (
              <iframe
                src={embedUrl}
                className={`w-full h-full border-0 ${
                  enabled ? "pointer-events-none" : ""
                }`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            )}
          </>
        )}

        {!displayUrl && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-800 text-white">
            <div className="w-16 h-16 rounded-full bg-white/20 backdrop-blur-sm border border-white/50 flex items-center justify-center mb-3">
              <VideoIcon
                size={32}
                className="text-white ml-1"
                fill="currentColor"
              />
            </div>
            <p className="text-sm font-medium text-gray-300">Video Player</p>
          </div>
        )}
      </div>
    </div>
  );
};

Video.craft = {
  props: {
    content: {
      url: "",
      autoplay: false,
      mute: true,
      loop: false,
      controls: true,
      overlayImage: "",
      actions: [],
      isNew: false,
      sourceType: "youtube",
      playIcon: {
        style: "default",
        color: "#ffffff",
        size: 64,
      },
    },
    layout: {
      width: "640px",
      height: "auto",
      aspectRatio: "16/9",
    },
    style: {
      default: {
        borderRadius: { tl: 0, tr: 0, bl: 0, br: 0 },
        boxShadow: "none",
        zIndex: 10,
      },
    },
  },
  related: { settings: VideoSettings },
};
